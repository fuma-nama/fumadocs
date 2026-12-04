import { useSyncExternalStore } from 'react';
import type { Preset } from './presets';

export const layouts = [
  { id: 'docs', name: 'Docs' },
  { id: 'notebook', name: 'Notebook' },
  { id: 'flux', name: 'Flux' },
  { id: 'glass', name: 'Glass' },
  { id: 'spacious', name: 'Spacious' },
  { id: 'home', name: 'Home' },
] as const;

export const tabs = [
  { id: 'layouts', name: 'Layouts' },
  { id: 'story', name: 'Story' },
  { id: 'openapi', name: 'OpenAPI' },
  { id: 'graphql', name: 'GraphQL' },
  { id: 'asyncapi', name: 'AsyncAPI' },
] as const;

export interface View {
  tab: (typeof tabs)[number]['id'];
  layout: (typeof layouts)[number]['id'];
  preset: Preset;
}

export interface ScreenState {
  ready: boolean;
  busy: boolean;
  /** 0 to 1 */
  scroll: number;
  /** the page's scheme, until flipped */
  dark: boolean;
}

const STORY = '/story/';
const DEMO = '/story/demo/';

/** the stories' arguments: `<story.Frame />` renders nothing until it has them */
const ARGS = { nav: { title: 'My Docs' } };

/**
 * The frame's own rules under the preset's: neutral's sidebar rule gives way to the preset, and the
 * fader is the scrollbar; on a touch screen the only one, so a swipe across the screen scrolls the
 * landing.
 */
const BASE = `.dark #nd-sidebar{--color-fd-muted:inherit;--color-fd-secondary:inherit;--color-fd-muted-foreground:inherit}
html{scrollbar-width:none}
@media (pointer:coarse){html{overflow:hidden}}
nextjs-portal{display:none}
`;

function storyOf(path: string | undefined): string | undefined {
  if (path?.startsWith(STORY) && !path.startsWith(DEMO))
    return path.slice(STORY.length).split('/', 1)[0];
}

function pageDark(): boolean {
  return document.documentElement.classList.contains('dark');
}

function reduced(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * shadcn/ui's preset reads your own variables, like `var(--background)`: this page's palette
 * stands in, so it inks again when the page changes theme
 */
function standIns(css: string, from: Element): string {
  const style = getComputedStyle(from);
  let out = ':root{';
  for (const [, name] of css.matchAll(/var\(--([\w-]+)\)/g)) {
    const token =
      name === 'sidebar' ? 'card' : name === 'destructive' ? 'error' : name.replace('sidebar-', '');
    out += `--${name}:${style.getPropertyValue(`--color-fd-${token}`)};`;
  }
  return `${out}}`;
}

export function createScreen(pages: string[]) {
  let state: ScreenState = { ready: false, busy: true, scroll: 0, dark: false };
  const listeners = new Set<() => void>();
  let frame: HTMLIFrameElement | null = null;
  let view: View | null = null;
  let booted = false;
  let page = 0;
  let shown: string | null = null;
  let going: string | null = null;
  let listening = false;
  /** the scheme the reader flipped the screen to, and the page's at the time */
  let flipped: { dark: boolean; against: boolean } | null = null;
  const sheets = new WeakMap<Document, { sheet: CSSStyleSheet; css: string }>();
  const watched = new WeakSet<Window>();

  function set(next: Partial<ScreenState>) {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  }

  function pathOf({ tab, layout }: View): string {
    if (tab !== 'layouts') return DEMO + tab;
    // the home layout has no tree
    return layout === 'home' || !pages[page] ? STORY + layout : `${STORY}${layout}/${pages[page]}`;
  }

  function post(message: object) {
    frame?.contentWindow?.postMessage(message, location.origin);
  }

  function measure() {
    const element = frame?.contentDocument?.scrollingElement;
    if (!element) return;
    const max = element.scrollHeight - element.clientHeight;
    set({ scroll: max > 0 ? element.scrollTop / max : 0 });
  }

  function ink() {
    const doc = frame?.contentDocument;
    const win = doc?.defaultView;
    const theirs = pageDark();
    const dark = flipped?.against === theirs ? flipped.dark : theirs;
    if (dark !== state.dark) set({ dark });
    if (!doc || !win || !view || !shown) return;
    let css = BASE + view.preset.css;
    // neutral is this site's own theme, with the section colour as its primary; another preset
    // brings its own
    if (view.preset.id !== 'neutral') css += ':root body{--color-fd-primary:inherit}';
    if (view.preset.id === 'shadcn') css = standIns(view.preset.css, frame!) + css;
    let adopted = sheets.get(doc);
    if (!adopted) {
      adopted = { sheet: new win.CSSStyleSheet(), css: '' };
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, adopted.sheet];
      sheets.set(doc, adopted);
      // the page's theme provider sets its scheme once it hydrates: the screen's stays
      new win.MutationObserver(ink).observe(doc.documentElement, { attributeFilter: ['class'] });
    }
    if (adopted.css !== css) {
      adopted.sheet.replaceSync(css);
      adopted.css = css;
    }
    doc.documentElement.classList.toggle('dark', dark);
    doc.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }

  function rendered(path: string) {
    const story = storyOf(path);
    if (story && story !== 'home') {
      const index = pages.indexOf(path.slice(STORY.length + story.length + 1));
      if (index !== -1) page = index;
    }
    const win = frame!.contentWindow!;
    if (!watched.has(win)) {
      watched.add(win);
      win.addEventListener('scroll', measure, { passive: true });
      win.addEventListener('resize', measure);
    }
    shown = path;
    if (path === going) {
      going = null;
      ink();
      win.scrollTo({ top: 0, behavior: 'instant' });
      set({ ready: true, busy: false });
    }
    measure();
  }

  function sync() {
    if (!frame || !booted || !view) return;
    const path = pathOf(view);
    const here = frame.contentWindow?.location.pathname;
    if (path === going || (!going && path === here)) return ink();
    going = path;
    set({ busy: true });
    if (listening && storyOf(path) && storyOf(here)) {
      post({ type: 'fumadocs-story:navigate', href: path, args: ARGS });
    } else if (frame.src) {
      listening = false;
      // in place of the frame's entry, so the back button leaves the page, not the screen
      frame.contentWindow!.location.replace(path);
    } else frame.src = path;
  }

  function onMessage(e: MessageEvent) {
    if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin) return;
    const { type, path } = e.data ?? {};
    if (type === 'fumadocs-story:ready') {
      listening = true;
      post({ type: 'fumadocs-story:args', args: ARGS });
    } else if (type === 'fumadocs-story:rendered' && typeof path === 'string') rendered(path);
  }

  /** a demo renders on the server: it has rendered once it loads */
  function onLoad() {
    const path = frame?.contentWindow?.location.pathname;
    if (path === going && !storyOf(path)) rendered(path);
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get: () => state,

    mount(element: HTMLIFrameElement | null) {
      if (!element) return;
      frame = element;
      const boot = () => {
        booted = true;
        sync();
      };
      const theme = new MutationObserver(ink);
      theme.observe(document.documentElement, { attributeFilter: ['class'] });
      element.addEventListener('load', onLoad);
      window.addEventListener('message', onMessage);
      ink();
      if (document.readyState === 'complete') boot();
      else window.addEventListener('load', boot, { once: true });

      return () => {
        window.removeEventListener('load', boot);
        window.removeEventListener('message', onMessage);
        element.removeEventListener('load', onLoad);
        theme.disconnect();
        frame = null;
      };
    },

    show(next: View) {
      view = next;
      sync();
    },

    step(by: number) {
      page = (page + by + pages.length) % pages.length;
      sync();
    },

    flip() {
      flipped = { dark: !state.dark, against: pageDark() };
      ink();
    },

    scrollTo(ratio: number) {
      const element = frame?.contentDocument?.scrollingElement;
      frame?.contentWindow?.scrollTo({
        top: ratio * (element ? element.scrollHeight - element.clientHeight : 0),
        behavior: 'instant',
      });
    },

    /** a screenful down, like the space bar */
    scrollPage() {
      const win = frame?.contentWindow;
      win?.scrollBy({ top: win.innerHeight * 0.85, behavior: reduced() ? 'instant' : 'smooth' });
    },

    search(shortcut: boolean) {
      const doc = frame?.contentDocument;
      const win = doc?.defaultView;
      if (!doc || !win) return;
      const trigger = shortcut
        ? null
        : doc.querySelector<HTMLElement>('[data-search-full], [data-search]');
      if (trigger) trigger.click();
      else
        win.dispatchEvent(
          new win.KeyboardEvent('keydown', {
            key: 'k',
            metaKey: true,
            ctrlKey: true,
            cancelable: true,
          }),
        );
      // the frame lost its focus to the key: back to the frame, and to an open dialog's input
      win.focus();
      doc.querySelector<HTMLElement>('[role="dialog"] input')?.focus();
    },

    enter() {
      const doc = frame?.contentDocument;
      const win = doc?.defaultView;
      if (!doc || !win) return;
      const dialog = doc.querySelector('[role="dialog"]');
      if (dialog)
        dialog.dispatchEvent(
          new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        );
      else win.scrollTo({ top: 0, behavior: reduced() ? 'instant' : 'smooth' });
    },
  };
}

export type Screen = ReturnType<typeof createScreen>;

/** one value of the screen's state, which hydrates as its first */
export function useScreen<K extends keyof ScreenState>(screen: Screen, key: K): ScreenState[K] {
  const get = () => screen.get()[key];
  return useSyncExternalStore(screen.subscribe, get, get);
}

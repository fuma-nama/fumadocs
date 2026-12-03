'use client';
import '../../landing.css';
import {
  type CSSProperties,
  type ReactNode,
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { Document } from 'fumadocs-openapi';
import { createOpenAPIPage } from 'fumadocs-openapi/ui';
import { apiHighlighter } from '@/lib/highlighter';
import { cn } from '@/lib/cn';
import { useTopLinks } from '../../../story/demo/screen';
import { move } from '../../ui/stage';
import { ADDED, field, open, path } from './demo';
import s from './frame.module.css';

/** what the landing tells the frame, again on every change */
export interface FrameState {
  type: 'generate:state';
  revision: number;
  /** the scene's moves, the stage's `data-armed` and `data-seen` */
  armed: boolean;
  seen: boolean;
  /** the schema's header is whole in the landing's view, so opening it scrolls nothing */
  drill: boolean;
}

/** the header of the schema's card in the frame's px, and the frame's height */
export interface Header {
  top: number;
  bottom: number;
  /** its scroll margin, which opening the schema scrolls it clear of */
  margin: number;
  viewport: number;
}

export type FrameMessage =
  | { type: 'generate:hello' }
  /** the first state is on screen */
  | { type: 'generate:ready'; header?: Header }
  | { type: 'generate:opened' }
  /** the visitor used the page */
  | { type: 'generate:stop' };

function post(message: FrameMessage) {
  window.parent.postMessage(message, location.origin);
}

function Built({
  at,
  redraw,
  className,
  children,
}: {
  at: number;
  /** drawn again when the schema changes */
  redraw?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-redraw={redraw || undefined}
      className={cn(move.render, className)}
      style={{ '--at': String(at) } as CSSProperties}
    >
      {children}
    </div>
  );
}

const OpenAPIPage = createOpenAPIPage({
  highlighter: apiHighlighter,
  content: {
    renderOperationLayout: (slots) => (
      <div className="grid grid-cols-[minmax(0,1fr)_420px] items-start gap-x-6 max-[480px]:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-y-4">
          <Built at={0}>{slots.apiPlayground}</Built>
          <Built at={4} redraw>
            {slots.responses}
          </Built>
        </div>
        {/* a phone's screen holds the left column */}
        <Built at={8} redraw className="max-[480px]:hidden">
          {slots.apiExample}
        </Built>
      </div>
    ),
  },
});

/** every `field` in the text of `element` */
function* rangesOf(element: Element, field: string) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const index = node.nodeValue?.indexOf(field) ?? -1;
    if (index === -1) continue;
    const range = new Range();
    range.setStart(node, index);
    range.setEnd(node, index + field.length);
    yield range;
  }
}

/** marks every `field` in the page's text, the schema's row and the example's key */
function mark(element: HTMLElement, field: string) {
  const update = () => {
    CSS.highlights.set(
      'added',
      new Highlight(...(element.hasAttribute('data-added') ? rangesOf(element, field) : [])),
    );
  };
  const observer = new MutationObserver(update);
  observer.observe(element, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['data-added'],
  });
  update();
  return () => {
    observer.disconnect();
    CSS.highlights.delete('added');
  };
}

/** the type of the response's `name` property, which opens its schema */
function typeOf(element: HTMLElement, name: string) {
  for (const code of element.querySelectorAll('[data-redraw] code')) {
    if (code.textContent?.replace(/[?*]$/, '') !== name) continue;
    return code.parentElement?.querySelector<HTMLButtonElement>('button:not([aria-live])');
  }
}

function opened(element: HTMLElement, name: string) {
  for (const crumb of element.querySelectorAll('[aria-current="page"]'))
    if (crumb.textContent === name) return true;
  return false;
}

/** where a card's content changes: the content, by its place in the card, and the field's line in it */
interface Change {
  card: Element;
  index: number;
  /** px from the content's top, a little above the field's text */
  line: number;
}

/** the changes `field` makes to each redrawn part: what's under the card's frame, from its line down */
function changesOf(element: HTMLElement, field: string) {
  const changes: Change[] = [];
  for (const part of element.querySelectorAll('[data-redraw]')) {
    const range = rangesOf(part, field).next().value;
    let content = range?.startContainer.parentElement;
    // up to the child of the card, the first ancestor drawing a frame
    while (
      content?.parentElement &&
      content.parentElement !== part &&
      getComputedStyle(content.parentElement).borderBottomWidth === '0px'
    )
      content = content.parentElement;
    const card = content?.parentElement;
    if (!range || !content || !card) continue;
    changes.push({
      card,
      index: Array.prototype.indexOf.call(card.children, content),
      line: range.getBoundingClientRect().top - 4 - content.getBoundingClientRect().top,
    });
  }
  return changes;
}

/** draws a card's content from the change's line down, or takes it away up to the line */
function redraw({ card, index, line }: Change, show: boolean) {
  const content = card.isConnected ? card.children[index] : undefined;
  // a card the page doesn't lay out, like the examples on a phone, has nothing to draw
  const height = content?.getBoundingClientRect().height;
  if (!content || !height) return;
  const cut = `inset(0 0 ${Math.max(0, 100 - (line / height) * 100)}% 0)`;
  return content.animate(
    [{ clipPath: show ? cut : 'inset(0)' }, { clipPath: show ? 'inset(0)' : cut }],
    // a removal holds its end until the revision commits
    {
      duration: show ? 600 : 400,
      easing: 'cubic-bezier(0.3, 0, 0.2, 1)',
      fill: show ? 'none' : 'forwards',
    },
  );
}

/**
 * Generate's screen: the API page in a frame of the landing, so its selects, menus and playground
 * open on the screen. The landing drives the revision and the scene; the page and its DOM work
 * stay here.
 */
export function Frame({ before, after }: { before: Document; after: Document }) {
  useTopLinks('/docs/next/integrations/openapi/api-page');
  const [shown, setShown] = useState(ADDED);
  const [scene, setScene] = useState({ armed: false, seen: false, synced: false });
  const added = shown % 2 === 0;
  const root = useRef<HTMLDivElement>(null);
  const target = useRef(ADDED);
  const current = useRef(ADDED);
  /** the changes move once the scene is seen, never under the landing's first state */
  const moving = useRef(false);
  const removing = useRef(false);
  /** the next revision draws in its changes; a removal passes the ones it took away */
  const landing = useRef<{ changes?: Change[]; out?: (Animation | undefined)[] } | null>(null);
  const retry = useRef<number>(undefined);
  const stopped = useRef(false);

  // the cards keep their frames: a change draws their content again from the field's line down,
  // and a removal mirrors it, the content going up to the line before the revision commits
  const converge = useEffectEvent(() => {
    const element = root.current;
    const next = target.current;
    if (removing.current || !element || next === current.current) return;
    const adding = next % 2 === 0;
    const animate =
      moving.current &&
      adding !== (current.current % 2 === 0) &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || adding) {
      landing.current = animate ? {} : null;
      current.current = next;
      return setShown(next);
    }
    const changes = changesOf(element, field);
    const out = changes.map((change) => redraw(change, false));
    removing.current = true;
    // a cancelled removal, when the page goes away, changes nothing
    void Promise.all(out.map((animation) => animation?.finished)).then(
      () => {
        removing.current = false;
        landing.current = { changes, out };
        current.current = next;
        setShown(next);
      },
      () => {
        removing.current = false;
      },
    );
  });

  useLayoutEffect(() => {
    const next = landing.current;
    landing.current = null;
    if (next && root.current) {
      for (const animation of next.out ?? []) animation?.cancel();
      for (const change of next.changes ?? changesOf(root.current, field)) redraw(change, true);
    }
    // pressed again meanwhile
    converge();
  }, [shown]);

  // the page opens a schema by scrolling its card into view, which reaches the landing: it opens
  // while the landing sees the header whole, and again until the page has hydrated and opened it
  const drill = useEffectEvent((on: boolean) => {
    clearTimeout(retry.current);
    const element = root.current;
    if (!on || stopped.current || !element) return;
    if (opened(element, open)) return post({ type: 'generate:opened' });
    typeOf(element, open)?.click();
    retry.current = window.setTimeout(() => drill(true), 150);
  });

  const onState = useEffectEvent((state: FrameState) => {
    target.current = state.revision;
    converge();
    moving.current = state.seen;
    setScene({ armed: state.armed, seen: state.seen, synced: true });
    drill(state.drill);
  });

  useLayoutEffect(() => {
    const element = root.current;
    if (!scene.synced || !element) return;
    const header = typeOf(element, open)?.closest('.rounded-xl')?.firstElementChild;
    if (!header) return post({ type: 'generate:ready' });
    const { top, bottom } = header.getBoundingClientRect();
    const margin = parseFloat(getComputedStyle(header).scrollMarginTop);
    post({ type: 'generate:ready', header: { top, bottom, margin, viewport: innerHeight } });
  }, [scene.synced]);

  useEffect(() => {
    const element = root.current;
    if (element && 'highlights' in CSS) return mark(element, field);
  }, []);

  useEffect(() => {
    const parent = window.parent;
    if (parent === window) return;
    const onMessage = (e: MessageEvent<FrameState>) => {
      if (e.source !== parent || e.origin !== location.origin) return;
      if (e.data?.type === 'generate:state') onState(e.data);
    };
    // the demo stops once the visitor uses the page
    const stop = () => {
      if (stopped.current) return;
      stopped.current = true;
      clearTimeout(retry.current);
      post({ type: 'generate:stop' });
    };
    const events = ['pointerdown', 'keydown', 'focusin'];
    for (const type of events) document.addEventListener(type, stop, true);
    addEventListener('message', onMessage);
    post({ type: 'generate:hello' });
    return () => {
      for (const type of events) document.removeEventListener(type, stop, true);
      removeEventListener('message', onMessage);
      clearTimeout(retry.current);
    };
  }, []);

  return (
    <div
      ref={root}
      data-stage="generate"
      data-armed={scene.armed || undefined}
      data-seen={scene.seen || undefined}
      data-added={added || undefined}
      className={cn(
        s.screen,
        'landing prose h-dvh max-w-none overflow-hidden px-6 py-5 [&_::highlight(added)]:text-orange-ink [&_pre]:leading-[1.5] max-[480px]:p-3',
      )}
    >
      <Suspense>
        <OpenAPIPage
          payload={{ bundled: added ? after : before, proxyUrl: '/api/proxy' }}
          operations={[{ path, method: 'get' }]}
        />
      </Suspense>
    </div>
  );
}

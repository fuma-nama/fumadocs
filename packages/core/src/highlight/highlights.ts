import type { Element, Properties, Root } from 'hast';
import type {
  CodeToHastOptions,
  ShikiTransformer,
  ShikiTransformerContext,
  ThemedToken,
  TokensResult,
} from '@shikijs/types';
import {
  createHighlighter,
  type CodeToTokensBaseOptions,
  type HighlighterOptions,
  type Language,
  type RegisteredHighlighter,
  type Theme,
  type ThemeFamily,
  type ThemeOptions,
} from '@pierre/highlights/core';
import githubLight from '@pierre/highlights/themes/github-light';
import githubDark from '@pierre/highlights/themes/github-dark';
import { themes as themeLoaders } from '@pierre/highlights/themes/loader';
import type { Highlighter } from '.';
import { languages as langLoaders } from './languages';

type ThemeInput = Theme | ThemeFamily | (string & {});

/**
 * The options of `codeToTokens()` in Highlights. Fumadocs UI expects the defaults: GitHub Light and GitHub Dark in
 * CSS variables (`defaultColor: false`) with the prefix `--shiki-`.
 */
export type HighlightsOptions = Omit<CodeToTokensBaseOptions, 'lang'> &
  Partial<Pick<HighlighterOptions, 'langs'>> & {
    /**
     * Themes by key, like `{ light, dark }`, or theme names from `@pierre/highlights/themes` like
     * `github-light`. Fumadocs UI shows them with CSS variables like `--shiki-light`.
     *
     * @defaultValue GitHub Light and GitHub Dark
     */
    themes?: Record<string, ThemeInput>;

    /** One theme in place of `themes`, its colors are inline. */
    theme?: ThemeInput;

    /**
     * Shiki transformers, run on the tokens of Highlights as a compatibility layer.
     */
    transformers?: ShikiTransformer[];
  };

export interface HighlightsHighlighter extends Required<Highlighter> {
  /** Create a highlighter with `options` in place of its own, like Shiki transformers for one pipeline. */
  override: (options: HighlightsOptions) => HighlightsHighlighter;
}

type Engine = Pick<RegisteredHighlighter, 'codeToTokens' | 'getLoadedLanguages'>;

/** in place of Highlights where WebAssembly is blocked, all code is plain text */
const plainEngine: Engine = {
  getLoadedLanguages: () => [],
  codeToTokens(code) {
    const tokens: ThemedToken[][] = [];
    let offset = 0;
    for (const line of String(code).split('\n')) {
      const content = line.endsWith('\r') ? line.slice(0, -1) : line;
      tokens.push(content ? [{ content, offset }] : []);
      offset += line.length + 1;
    }
    return { tokens, bg: 'inherit', fg: 'inherit' };
  },
};

/** a Content Security Policy without `'wasm-unsafe-eval'` blocks it, and some browsers turn it off */
async function supportsWebAssembly(): Promise<boolean> {
  try {
    // the smallest module: the magic number and the version
    await WebAssembly.compile(new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]));
    return true;
  } catch {
    return false;
  }
}

interface LangState {
  highlighter?: Engine;
  langs: Set<Language>;
  names: Set<string>;
  synced: number;
}

async function loadLanguages(state: LangState, names: string[]): Promise<void> {
  if (state.highlighter === plainEngine) return;
  const missing: string[] = [];
  for (const name of names) {
    const lower = name.toLowerCase();
    if (!state.names.has(lower)) missing.push(lower);
  }
  if (state.highlighter && state.synced === state.langs.size && missing.length === 0) return;

  for (const mod of await Promise.all(missing.map((name) => langLoaders.get(name)?.()))) {
    if (mod) state.langs.add(mod.default);
  }
  if (state.highlighter && state.synced === state.langs.size) return;

  const size = state.langs.size;
  let next: Engine;
  try {
    next = await createHighlighter({ langs: [...state.langs], themes: [] });
  } catch (error) {
    if (await supportsWebAssembly()) throw error;
    if (state.highlighter !== plainEngine)
      console.warn(
        "[Fumadocs] Code isn't highlighted because WebAssembly is blocked. If your site has a Content Security Policy, add `'wasm-unsafe-eval'` to `script-src`.",
      );
    state.highlighter = plainEngine;
    return;
  }
  if (size > state.synced) {
    state.highlighter = next;
    state.names = new Set(next.getLoadedLanguages());
    state.synced = size;
  }
}

async function loadTheme(input: ThemeInput): Promise<Theme | ThemeFamily> {
  if (typeof input !== 'string') return input;
  const load = Object.hasOwn(themeLoaders, input) ? themeLoaders[input] : undefined;
  if (!load) throw new Error(`[Fumadocs] Highlights has no theme named "${input}".`);
  return (await load()).default;
}

async function resolveThemes(
  theme: ThemeInput | undefined,
  themes: Record<string, ThemeInput>,
): Promise<{ options: ThemeOptions; themeName: string }> {
  if (theme) {
    const resolved = await loadTheme(theme);
    return { options: { theme: resolved }, themeName: themeId(resolved) };
  }
  const map = Object.fromEntries(
    await Promise.all(
      Object.entries(themes).map(async ([k, v]) => [k, await loadTheme(v)] as const),
    ),
  );
  return {
    options: { themes: map },
    themeName: `shiki-themes ${Object.values(map).map(themeId).join(' ')}`,
  };
}

const enforceOrder = { pre: -1, post: 1 } as const;

/**
 * A highlighter using `@pierre/highlights`, `loadLanguage()` loads the languages. Code in other languages is
 * highlighted as plain text, and so is all code where WebAssembly is blocked.
 *
 * The options go to Highlights. By default, GitHub Light and GitHub Dark color the tokens with CSS variables like
 * `--shiki-light`, as Fumadocs UI expects.
 */
export function createHighlights(highlightsOptions: HighlightsOptions = {}): HighlightsHighlighter {
  return createHighlightsInstance(highlightsOptions);
}

function createHighlightsInstance(
  highlightsOptions: HighlightsOptions,
  sharedState?: LangState,
): HighlightsHighlighter {
  const {
    theme,
    themes = { light: githubLight, dark: githubDark },
    defaultColor = false,
    cssVariablePrefix = '--shiki-',
    transformers = [],
    langs,
    ...rest
  } = highlightsOptions;
  const state: LangState = sharedState ?? { langs: new Set(langs), names: new Set(), synced: -1 };
  const sorted = transformers.toSorted(
    (a, b) => (a.enforce ? enforceOrder[a.enforce] : 0) - (b.enforce ? enforceOrder[b.enforce] : 0),
  );
  let resolved: { options: ThemeOptions; themeName: string } | undefined;

  function tokenize(code: string, lang: string): TokensResult {
    if (!state.highlighter || !resolved)
      throw new Error('[Fumadocs] call `loadLanguage()` before highlighting.');
    lang = lang.toLowerCase();
    const result = state.highlighter.codeToTokens(code, {
      ...rest,
      ...resolved.options,
      defaultColor,
      cssVariablePrefix,
      lang: state.names.has(lang) ? lang : 'text',
    });
    return { ...result, themeName: resolved.themeName };
  }

  return {
    async loadLanguage(...names) {
      await Promise.all([
        resolved ? undefined : resolveThemes(theme, themes).then((r) => (resolved = r)),
        loadLanguages(state, names),
      ]);
    },
    codeToHast: (code, options) =>
      toHast(code, { ...options, transformers: sorted } as CodeToHastOptions, tokenize),
    override(options) {
      const next = { ...highlightsOptions, ...options };
      if (options.themes) delete next.theme;
      if (options.theme) delete next.themes;
      return createHighlightsInstance(next, options.langs === undefined ? state : undefined);
    },
  };
}

function themeId(input: Theme | ThemeFamily): string {
  const theme = 'themes' in input ? input.themes[0] : input;
  return theme?.id ?? theme?.name?.toLowerCase().replaceAll(' ', '-') ?? '';
}

/**
 * White space joins the next token, as in Shiki (its default `mergeWhitespaces`), its transformers expect it.
 */
function mergeTokens(lines: ThemedToken[][]): ThemedToken[][] {
  const out: ThemedToken[][] = [];
  for (const line of lines) {
    const merged: ThemedToken[] = [];
    let carry = '';
    let offset = 0;
    for (let i = 0; i < line.length; i++) {
      const token = line[i];
      if (i < line.length - 1 && /^\s+$/.test(token.content)) {
        if (!carry) offset = token.offset;
        carry += token.content;
      } else if (carry) {
        merged.push({ ...token, offset, content: carry + token.content });
        carry = '';
      } else {
        merged.push(token);
      }
    }
    out.push(merged);
  }
  return out;
}

function getTokenStyle({ htmlStyle, color, bgColor, fontStyle = 0 }: ThemedToken): string {
  const decoration = `${fontStyle & 4 ? 'underline ' : ''}${fontStyle & 8 ? 'line-through' : ''}`;
  const styles: Record<string, string | undefined> = htmlStyle ?? {
    color,
    'background-color': bgColor,
    'font-style': fontStyle & 1 ? 'italic' : undefined,
    'font-weight': fontStyle & 2 ? 'bold' : undefined,
    'text-decoration': decoration.trimEnd() || undefined,
  };
  let style = '';
  for (const key in styles) {
    if (styles[key]) style += `${style ? ';' : ''}${key}:${styles[key]}`;
  }
  return style;
}

function addClassToHast(node: Element, className: string | string[]): Element {
  const current = node.properties.class;
  const classes = Array.isArray(current)
    ? current
    : typeof current === 'string'
      ? current.split(/\s+/)
      : [];
  for (const name of Array.isArray(className) ? className : className.split(/\s+/)) {
    if (name && !classes.includes(name)) classes.push(name);
  }
  node.properties.class = classes;
  return node;
}

/**
 * The `codeToHast()` + `tokensToHast()` pipeline of Shiki without pulling in `@shikijs/core`.
 */
function toHast(
  source: string,
  options: CodeToHastOptions,
  tokenize: (code: string, lang: string) => TokensResult,
): Root {
  const { structure = 'classic', transformers = [] } = options;
  let tokens: ThemedToken[][] = [];
  let root: Root = { type: 'root', children: [] };
  let pre: Element = { type: 'element', tagName: 'pre', properties: {}, children: [] };
  let codeEl: Element = { type: 'element', tagName: 'code', properties: {}, children: [] };
  const lines: Element[] = [];
  const context: ShikiTransformerContext = {
    meta: {},
    options,
    structure,
    addClassToHast,
    codeToHast: (raw, opts) => toHast(raw, opts, tokenize),
    codeToTokens: (raw, { lang = 'text' }) => tokenize(raw, lang),
    get source() {
      return source;
    },
    get tokens() {
      return tokens;
    },
    get root() {
      return root;
    },
    get pre() {
      return pre;
    },
    get code() {
      return codeEl;
    },
    get lines() {
      return lines;
    },
  };

  for (const t of transformers) source = t.preprocess?.call(context, source, options) || source;
  const result = tokenize(source, options.lang);
  tokens = mergeTokens(result.tokens);
  for (const t of transformers) tokens = t.tokens?.call(context, tokens) || tokens;

  const properties: Properties = {
    class: `shiki ${result.themeName}`,
    style: result.rootStyle || `background-color:${result.bg};color:${result.fg}`,
    tabindex: '0',
  };
  for (const key in options.meta) {
    if (!key.startsWith('_')) properties[key] = options.meta[key] as Properties[string];
  }
  pre.properties = properties;

  for (let i = 0; i < tokens.length; i++) {
    let line: Element = {
      type: 'element',
      tagName: 'span',
      properties: { class: 'line' },
      children: [],
    };
    let col = 0;
    for (const token of tokens[i]) {
      let span: Element = {
        type: 'element',
        tagName: 'span',
        properties: { ...token.htmlAttrs },
        children: [{ type: 'text', value: token.content }],
      };
      const style = getTokenStyle(token);
      if (style) span.properties.style = style;
      for (const t of transformers) {
        span = t.span?.call(context, span, i + 1, col, line, token) || span;
      }
      line.children.push(span);
      col += token.content.length;
    }

    if (structure === 'classic') {
      for (const t of transformers) line = t.line?.call(context, line, i + 1) || line;
      if (i > 0) codeEl.children.push({ type: 'text', value: '\n' });
      codeEl.children.push(line);
    }
    lines.push(line);
  }

  if (structure === 'inline') codeEl.children = lines;
  for (const t of transformers) codeEl = t.code?.call(context, codeEl) || codeEl;

  if (structure === 'classic') {
    pre.children.push(codeEl);
    for (const t of transformers) pre = t.pre?.call(context, pre) || pre;
    root.children.push(pre);
  } else {
    for (let i = 0; i < codeEl.children.length; i++) {
      const line = codeEl.children[i];
      if (i > 0)
        root.children.push({ type: 'element', tagName: 'br', properties: {}, children: [] });
      if (line.type === 'element') root.children.push(...line.children);
    }
  }

  for (const t of transformers) root = t.root?.call(context, root) || root;
  return root;
}

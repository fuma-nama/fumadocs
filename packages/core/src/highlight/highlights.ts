import type { Element, Properties, Root } from 'hast';
import type {
  CodeToHastOptions,
  ShikiTransformer,
  ShikiTransformerContext,
  ShikiTransformerContextCommon,
  ShikiTransformerContextSource,
  ThemedToken,
  TokensResult,
} from '@shikijs/types';
import type { Theme } from '@pierre/highlights';
import type { Highlighter } from '.';

/** A theme of `@pierre/highlights/themes`, or its name like `github-light`. */
type ThemeInput = Theme | (string & {});

export interface HighlightsOptions {
  /**
   * Themes by key, like `{ light, dark }`. Fumadocs UI shows them with CSS variables like `--shiki-light`.
   *
   * @defaultValue GitHub Light and GitHub Dark
   */
  themes?: Record<string, ThemeInput>;

  /** One theme in place of `themes`, its colors are inline. */
  theme?: ThemeInput;

  /**
   * The key of the theme in `themes` with inline colors, or `light-dark()` for both. The others use CSS variables.
   *
   * @defaultValue false
   */
  defaultColor?: string | false;

  /** Highlight languages as others, like `{ 'my-lang': 'ts' }`. */
  langAlias?: Record<string, string>;

  /**
   * The language of code in languages Highlights doesn't have, `false` throws an error.
   *
   * @defaultValue 'text'
   */
  fallbackLanguage?: string | false;

  /**
   * Shiki transformers, run on the tokens of Highlights as a compatibility layer.
   */
  shikiTransformers?: ShikiTransformer[];
}

export interface HighlightsHighlighter extends Required<Highlighter> {
  /** Create a highlighter with `options` in place of its own, like other Shiki transformers. */
  override: (options: HighlightsOptions) => HighlightsHighlighter;
}

/**
 * A highlighter using `@pierre/highlights`, it loads Highlights and the themes in `loadLanguage()`. Languages are
 * built in.
 */
export function createHighlights(highlightsOptions: HighlightsOptions = {}): HighlightsHighlighter {
  const {
    theme: themeInput,
    themes: themesInput = themeInput ? undefined : { light: 'github-light', dark: 'github-dark' },
    defaultColor = false,
    langAlias,
    fallbackLanguage = 'text',
    shikiTransformers = [],
  } = highlightsOptions;
  let loaded:
    | {
        engine: typeof import('@pierre/highlights');
        theme?: Theme;
        themes?: Record<string, Theme>;
        themeName: string;
      }
    | undefined;
  let loading: Promise<void> | undefined;

  async function load() {
    const [engine, { themes: loaders }] = await Promise.all([
      import('@pierre/highlights'),
      import('@pierre/highlights/themes/loader'),
    ]);
    const resolve = async (input: ThemeInput) => {
      if (typeof input !== 'string') return input;
      const loader = loaders[input];
      if (!loader) throw new Error(`[Fumadocs] Highlights has no theme named "${input}".`);
      return (await loader()).default;
    };

    if (themesInput) {
      const themes: Record<string, Theme> = {};
      await Promise.all(
        Object.entries(themesInput).map(async ([key, value]) => {
          themes[key] = await resolve(value);
        }),
      );
      loaded = {
        engine,
        themes,
        themeName: `shiki-themes ${Object.values(themes).map(themeId).join(' ')}`,
      };
    } else {
      const theme = await resolve(themeInput!);
      loaded = { engine, theme, themeName: themeId(theme) };
    }
  }

  function tokenize(code: string, lang: string): TokensResult {
    if (!loaded) throw new Error('[Fumadocs] call `loadLanguage()` before highlighting.');
    const { engine, theme, themes, themeName } = loaded;
    lang = langAlias?.[lang] ?? lang;
    if (!engine.isSupportedLanguage(lang)) {
      if (fallbackLanguage === false)
        throw new Error(
          `Unknown language "${lang}" in a code block. Correct it, or set \`fallbackLanguage: 'text'\`.`,
        );
      lang = engine.isSupportedLanguage(fallbackLanguage) ? fallbackLanguage : 'text';
    }

    const result = engine.codeToTokens(code, {
      lang,
      ...(theme ? { theme } : { themes: themes!, defaultColor }),
      cssVariablePrefix: '--shiki-',
    });
    return { ...result, themeName } as TokensResult;
  }

  function render(code: string, options: CodeToHastOptions): Root {
    const transformers = (options.transformers ?? []).toSorted((a, b) => order(a) - order(b));
    const context: ShikiTransformerContextCommon = {
      meta: {},
      options,
      codeToHast: render,
      codeToTokens: (code, { lang = 'text' }) => tokenize(code, lang),
    };

    for (const transformer of transformers) {
      code = transformer.preprocess?.call(context, code, options) || code;
    }

    const result = tokenize(code, options.lang);
    let tokens = mergeTokens(result.tokens);
    const source: ShikiTransformerContextSource = { ...context, source: code };
    for (const transformer of transformers) {
      tokens = transformer.tokens?.call(source, tokens) || tokens;
    }

    return tokensToHast(tokens, { ...result, ...options }, transformers, source);
  }

  return {
    loadLanguage: () =>
      (loading ??= load().catch((error: unknown) => {
        loading = undefined;
        throw error;
      })),
    codeToHast: (code, codeOptions) =>
      render(code, { ...codeOptions, transformers: shikiTransformers } as CodeToHastOptions),
    override: (options) => createHighlights({ ...highlightsOptions, ...options }),
  };
}

/** the id of a theme like in Shiki, such as `github-light` */
function themeId(theme: Theme): string {
  return theme.id ?? theme.name.toLowerCase().replaceAll(' ', '-');
}

function order(transformer: ShikiTransformer) {
  if (transformer.enforce === 'pre') return -1;
  if (transformer.enforce === 'post') return 1;
  return 0;
}

/**
 * White space tokens join the next token, like the default `mergeWhitespaces` of Shiki: its transformers
 * expect it, the notations find comment-only lines as lines of one token. Neighbours of the same style merge
 * like in Shiki, whose tokens change only where the style does.
 */
function mergeTokens(lines: ThemedToken[][]): ThemedToken[][] {
  const out: ThemedToken[][] = [];
  for (const line of lines) {
    const merged: ThemedToken[] = [];
    let carry = '';
    let offset = 0;
    for (let i = 0; i < line.length; i++) {
      let token = line[i];
      // underline and strikethrough show on white space
      const mergeable = ((token.fontStyle ?? 0) & 12) === 0;
      if (mergeable && i < line.length - 1 && /^\s+$/.test(token.content)) {
        if (!carry) offset = token.offset;
        carry += token.content;
        continue;
      }
      if (carry && mergeable) {
        token = { ...token, offset, content: carry + token.content };
      } else if (carry) {
        merged.push({ content: carry, offset });
      }
      carry = '';

      const last = merged.at(-1);
      if (
        last &&
        last.color === token.color &&
        last.fontStyle === token.fontStyle &&
        sameStyle(last.htmlStyle, token.htmlStyle)
      ) {
        merged[merged.length - 1] = { ...last, content: last.content + token.content };
      } else {
        merged.push(token);
      }
    }
    out.push(merged);
  }
  return out;
}

function sameStyle(a: Record<string, string> | undefined, b: Record<string, string> | undefined) {
  if (a === b) return true;
  if (!a || !b) return false;
  let size = 0;
  for (const key in a) {
    if (a[key] !== b[key]) return false;
    size++;
  }
  for (const _ in b) size--;
  return size === 0;
}

function getTokenStyle(token: ThemedToken): string {
  // tokens of a single theme have their colors in fields, like in Shiki
  const htmlStyle = token.htmlStyle ?? {
    color: token.color,
    'font-style': token.fontStyle! & 1 ? 'italic' : undefined,
    'font-weight': token.fontStyle! & 2 ? 'bold' : undefined,
  };
  let style = '';
  for (const key in htmlStyle) {
    const value = htmlStyle[key as keyof typeof htmlStyle];
    if (value) style += `${style ? ';' : ''}${key}:${value}`;
  }
  return style;
}

function addClassToHast(node: Element, className: string | string[]): Element {
  if (!className) return node;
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
 * Render Shiki tokens into Shiki's hast structure, with transformers applied.
 */
function tokensToHast(
  tokens: ThemedToken[][],
  options: CodeToHastOptions & Omit<TokensResult, 'tokens'>,
  transformers: ShikiTransformer[],
  source: ShikiTransformerContextSource,
): Root {
  const { structure = 'classic' } = options;
  const properties: Properties = {
    class: `shiki ${options.themeName ?? ''}`,
    style: options.rootStyle || `background-color:${options.bg};color:${options.fg}`,
    tabindex: '0',
  };
  for (const [key, value] of Object.entries(options.meta ?? {})) {
    if (!key.startsWith('_')) properties[key] = value as never;
  }

  const lines: Element[] = [];
  let root: Root = { type: 'root', children: [] };
  let pre: Element = { type: 'element', tagName: 'pre', properties, children: [] };
  let code: Element = { type: 'element', tagName: 'code', properties: {}, children: [] };
  const context: ShikiTransformerContext = {
    ...source,
    structure,
    addClassToHast,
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
      return code;
    },
    get lines() {
      return lines;
    },
  };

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

      for (const transformer of transformers) {
        span = transformer.span?.call(context, span, i + 1, col, line, token) || span;
      }
      line.children.push(span);
      col += token.content.length;
    }

    if (structure === 'classic') {
      for (const transformer of transformers) {
        line = transformer.line?.call(context, line, i + 1) || line;
      }
    }
    lines.push(line);
  }

  for (let i = 0; i < lines.length; i++) {
    if (i > 0 && structure === 'classic') code.children.push({ type: 'text', value: '\n' });
    code.children.push(lines[i]);
  }
  for (const transformer of transformers) {
    code = transformer.code?.call(context, code) || code;
  }

  if (structure === 'classic') {
    pre.children.push(code);
    for (const transformer of transformers) {
      pre = transformer.pre?.call(context, pre) || pre;
    }
    root.children.push(pre);
  } else {
    for (let i = 0; i < code.children.length; i++) {
      const line = code.children[i];
      if (i > 0)
        root.children.push({ type: 'element', tagName: 'br', properties: {}, children: [] });
      if (line.type === 'element') root.children.push(...line.children);
    }
  }

  for (const transformer of transformers) {
    root = transformer.root?.call(context, root) || root;
  }
  return root;
}

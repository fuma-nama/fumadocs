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
import { languages as loaders } from './languages';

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

// every highlighter shares the languages, a highlighter of Highlights can't add languages so a new one is created
const languages = new Set<Language>();
let registered:
  | { highlighter: RegisteredHighlighter; names: Set<string>; size: number }
  | undefined;
let updating = Promise.resolve();

async function loadLanguages(...langs: string[]): Promise<void> {
  // loaded languages don't wait for the highlighters being created
  const names = registered?.size === languages.size ? registered.names : undefined;
  if (names && langs.every((lang) => names.has(lang.toLowerCase()))) return;

  for (const module of await Promise.all(
    langs.map((lang) => loaders.get(lang.toLowerCase())?.()),
  )) {
    if (module) languages.add(module.default);
  }

  // an update creates a highlighter with every language loaded until then, so the next ones skip
  const update = async () => {
    if (registered?.size === languages.size) return;
    const size = languages.size;
    const highlighter = await createHighlighter({ langs: [...languages], themes: [] });
    registered = { highlighter, size, names: new Set(highlighter.getLoadedLanguages()) };
  };
  await (updating = updating.then(update, update));
}

async function loadTheme(input: ThemeInput): Promise<Theme | ThemeFamily> {
  if (typeof input !== 'string') return input;
  const load = Object.hasOwn(themeLoaders, input) ? themeLoaders[input] : undefined;
  if (!load) throw new Error(`[Fumadocs] Highlights has no theme named "${input}".`);
  return (await load()).default;
}

/**
 * A highlighter using `@pierre/highlights`, `loadLanguage()` loads the languages. Code in other languages is
 * highlighted as plain text.
 *
 * The options go to Highlights. By default, GitHub Light and GitHub Dark color the tokens with CSS variables like
 * `--shiki-light`, as Fumadocs UI expects.
 */
export function createHighlights(highlightsOptions: HighlightsOptions = {}): HighlightsHighlighter {
  const {
    theme,
    themes = { light: githubLight, dark: githubDark },
    defaultColor = false,
    cssVariablePrefix = '--shiki-',
    transformers = [],
    langs,
    ...rest
  } = highlightsOptions;
  if (langs) for (const lang of langs) languages.add(lang);
  const sorted = transformers.toSorted((a, b) => order(a) - order(b));

  let resolved: ThemeOptions | undefined;
  let themeName = '';

  async function resolveThemes() {
    const next: ThemeOptions = theme
      ? { theme: await loadTheme(theme) }
      : {
          themes: Object.fromEntries(
            await Promise.all(
              Object.entries(themes).map(async ([k, v]) => [k, await loadTheme(v)] as const),
            ),
          ),
        };
    themeName = next.theme
      ? themeId(next.theme)
      : `shiki-themes ${Object.values(next.themes).map(themeId).join(' ')}`;
    resolved = next;
  }

  function tokenize(code: string, lang: string): TokensResult {
    if (!registered || !resolved)
      throw new Error('[Fumadocs] call `loadLanguage()` before highlighting.');
    lang = lang.toLowerCase();
    const result = registered.highlighter.codeToTokens(code, {
      ...rest,
      ...resolved,
      defaultColor,
      cssVariablePrefix,
      lang: registered.names.has(lang) ? lang : 'text',
    });
    return { ...result, themeName };
  }

  // the steps of `codeToHast()` in Shiki
  function render(code: string, options: CodeToHastOptions): Root {
    const { transformers = [] } = options;
    const context: ShikiTransformerContextCommon = {
      meta: {},
      options,
      codeToHast: render,
      codeToTokens: (code, { lang = 'text' }) => tokenize(code, lang),
    };

    for (const transformer of transformers) {
      code = transformer.preprocess?.call(context, code, options) || code;
    }
    const { tokens, ...result } = tokenize(code, options.lang);
    const source = { ...context, source: code };
    let merged = mergeTokens(tokens);
    for (const transformer of transformers) {
      merged = transformer.tokens?.call(source, merged) || merged;
    }

    return tokensToHast(merged, { ...options, ...result }, transformers, source);
  }

  return {
    async loadLanguage(...langs) {
      await Promise.all([resolved ? undefined : resolveThemes(), loadLanguages(...langs)]);
    },
    codeToHast: (code, options) =>
      render(code, { ...options, transformers: sorted } as CodeToHastOptions),
    override(options) {
      const next = { ...highlightsOptions, ...options };
      if (options.themes) delete next.theme;
      if (options.theme) delete next.themes;
      return createHighlights(next);
    },
  };
}

function themeId(input: Theme | ThemeFamily): string {
  const theme = 'themes' in input ? input.themes[0] : input;
  return theme?.id ?? theme?.name?.toLowerCase().replaceAll(' ', '-') ?? '';
}

function order(transformer: ShikiTransformer) {
  if (transformer.enforce === 'pre') return -1;
  if (transformer.enforce === 'post') return 1;
  return 0;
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
  // tokens of a single theme have their colors in fields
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
 * The `tokensToHast()` of Shiki: its exported one needs `@shikijs/core` and its dependencies at runtime.
 */
function tokensToHast(
  tokens: ThemedToken[][],
  options: CodeToHastOptions & Omit<TokensResult, 'tokens'>,
  transformers: ShikiTransformer[],
  source: ShikiTransformerContextSource,
): Root {
  const { structure = 'classic' } = options;
  const properties: Properties = {
    class: `shiki ${options.themeName}`,
    style: options.rootStyle || `background-color:${options.bg};color:${options.fg}`,
    tabindex: '0',
  };
  for (const key in options.meta) {
    if (!key.startsWith('_')) properties[key] = options.meta[key] as Properties[string];
  }

  let root: Root = { type: 'root', children: [] };
  let pre: Element = { type: 'element', tagName: 'pre', properties, children: [] };
  let code: Element = { type: 'element', tagName: 'code', properties: {}, children: [] };
  const lines: Element[] = [];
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
      if (i > 0) code.children.push({ type: 'text', value: '\n' });
      code.children.push(line);
    }
    lines.push(line);
  }

  if (structure === 'inline') code.children = lines;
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

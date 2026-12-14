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
import type { Language, RegisteredHighlighter, Theme, ThemeOptions } from '@pierre/highlights/core';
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

  /**
   * Shiki transformers, run on the tokens of Highlights as a compatibility layer.
   */
  shikiTransformers?: ShikiTransformer[];
}

export interface HighlightsHighlighter extends Required<Highlighter> {
  /** Create a highlighter with `options` in place of its own, like other Shiki transformers. */
  override: (options: HighlightsOptions) => HighlightsHighlighter;
}

interface Colors {
  options: ThemeOptions<Theme>;
  themeName: string;
}

// every highlighter shares the languages, a new Highlights highlighter is created with all of them
let registered:
  | { highlighter: RegisteredHighlighter; languages: Set<Language>; names: Set<string> }
  | undefined;
let registering: Promise<void> = Promise.resolve();
// languages loaded at the same time are registered together, each registration discards the instances of lexers
const pending = new Set<Language>();

async function register(langs: string[]): Promise<void> {
  const names: string[] = [];
  for (const lang of langs) {
    const name = lang.toLowerCase();
    if (!registered?.names.has(name)) names.push(name);
  }
  if (registered && names.length === 0) return;

  const [{ languages }, core] = await Promise.all([
    import('./languages'),
    import('@pierre/highlights/core'),
  ]);
  for (const module of await Promise.all(names.map((name) => languages.get(name)?.()))) {
    if (module) pending.add(module.default);
  }

  const update = async () => {
    const langs = new Set(registered?.languages);
    for (const lang of pending) langs.add(lang);
    pending.clear();
    if (registered && langs.size === registered.languages.size) return;

    const highlighter = await core.createHighlighter({ langs: [...langs], themes: [] });
    registered = {
      highlighter,
      languages: langs,
      names: new Set(highlighter.getLoadedLanguages()),
    };
  };
  await (registering = registering.then(update, update));
}

/**
 * A highlighter using `@pierre/highlights`, `loadLanguage()` loads the languages and the default themes. Code in
 * other languages is highlighted as plain text.
 */
export function createHighlights(highlightsOptions: HighlightsOptions = {}): HighlightsHighlighter {
  const { theme, themes, defaultColor = false, shikiTransformers = [] } = highlightsOptions;
  let colors: Colors | undefined;
  let loadingColors: Promise<void> | undefined;

  async function loadColors() {
    if (theme) {
      const resolved = await resolveTheme(theme);
      colors = { options: { theme: resolved }, themeName: themeId(resolved) };
      return;
    }

    const resolved: Record<string, Theme> = {};
    if (themes) {
      await Promise.all(
        Object.entries(themes).map(async ([key, value]) => {
          resolved[key] = await resolveTheme(value);
        }),
      );
    } else {
      const [light, dark] = await Promise.all([
        import('@pierre/highlights/themes/github-light'),
        import('@pierre/highlights/themes/github-dark'),
      ]);
      resolved.light = light.default;
      resolved.dark = dark.default;
    }
    colors = {
      options: { themes: resolved },
      themeName: `shiki-themes ${Object.values(resolved).map(themeId).join(' ')}`,
    };
  }

  function tokenize(code: string, lang: string): TokensResult {
    if (!registered || !colors)
      throw new Error('[Fumadocs] call `loadLanguage()` before highlighting.');
    lang = lang.toLowerCase();
    const result = registered.highlighter.codeToTokens(code, {
      lang: registered.names.has(lang) ? lang : 'text',
      ...colors.options,
      defaultColor,
      cssVariablePrefix: '--shiki-',
    });
    return { ...result, themeName: colors.themeName };
  }

  // the steps of `codeToHast()` in Shiki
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
      await Promise.all([(loadingColors ??= loadColors()), register(langs)]);
    },
    codeToHast: (code, codeOptions) =>
      render(code, { ...codeOptions, transformers: shikiTransformers } as CodeToHastOptions),
    override: (options) => createHighlights({ ...highlightsOptions, ...options }),
  };
}

// the index of themes loads only for their names
async function resolveTheme(input: ThemeInput): Promise<Theme> {
  if (typeof input !== 'string') return input;
  const { themes } = await import('@pierre/highlights/themes/loader');
  const load = themes[input];
  if (!load) throw new Error(`[Fumadocs] Highlights has no theme named "${input}".`);
  return (await load()).default;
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
 * Tokens of Shiki: white space joins the next token (its default `mergeWhitespaces`, its transformers expect it), and
 * neighbours of the same style merge.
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

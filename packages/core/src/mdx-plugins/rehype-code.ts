import type { Root } from 'hast';
import type { Transformer } from 'unified';
import type { ShikiTransformer } from '@shikijs/types';
import { isSupportedLanguage, type Theme } from '@pierre/highlights/core';
import { themes as themeLoaders } from '@pierre/highlights/themes/loader';
import {
  createHighlights,
  type HighlightsHighlighter,
  type HighlightsOptions,
} from '@/highlight/highlights';
import * as base from './rehype-code.core';

/** A theme of Highlights, or the name of one in `@pierre/highlights/themes` like `github-light`. */
type ThemeInput = Theme | (string & {});

export type RehypeCodeOptions = base.RehypeCodeFromHighlighterOptions & {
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
  defaultColor?: HighlightsOptions['defaultColor'];

  /** Highlight languages as others, like `{ 'my-lang': 'ts' }`. */
  langAlias?: Record<string, string>;

  /**
   * The language of code in languages Highlights doesn't have, they throw an error without it.
   */
  fallbackLanguage?: string;

  /**
   * Add `language-*` class to code element
   *
   * @default false
   */
  addLanguageClass?: boolean;

  /**
   * Wrap code blocks in `<Tab>` component when "tab" meta string presents
   *
   * @defaultValue true
   */
  tab?: boolean;
};

export const rehypeCodeDefaultOptions: RehypeCodeOptions = base.rehypeCodeDefaultOptions();

/**
 * Highlight code blocks with Highlights, from the options of Shiki.
 */
export function rehypeCode(options?: Partial<RehypeCodeOptions>): Transformer<Root, Root> {
  const {
    themes,
    theme,
    defaultColor,
    langAlias,
    fallbackLanguage,
    tab,
    addLanguageClass,
    transformers = [],
    ...rest
  }: RehypeCodeOptions = { ...rehypeCodeDefaultOptions, ...options };
  const extra: ShikiTransformer[] = [];
  if (tab !== false) extra.push(base.transformerTab());
  if (addLanguageClass) extra.push(transformerAddLanguage());

  function resolveLanguage(lang: string): string | undefined {
    lang = langAlias?.[lang] ?? lang;
    return isSupportedLanguage(lang) ? lang : fallbackLanguage;
  }

  let resolvingThemes: Promise<HighlightsOptions> | undefined;
  async function resolveThemes(): Promise<HighlightsOptions> {
    if (theme) return { theme: await loadTheme(theme) };
    if (!themes) return {};
    const resolved: Record<string, Theme> = {};
    await Promise.all(
      Object.entries(themes).map(async ([key, value]) => {
        resolved[key] = await loadTheme(value);
      }),
    );
    return { themes: resolved };
  }

  return base.rehypeCodeFromHighlighter(
    ({ transformers }) => {
      let highlighter: HighlightsHighlighter | undefined;

      return {
        async loadLanguage(...langs) {
          const themeOptions = await (resolvingThemes ??= resolveThemes());
          highlighter ??= createHighlights({
            ...themeOptions,
            defaultColor,
            shikiTransformers: transformers,
          });
          const names: string[] = [];
          for (const lang of langs) {
            const name = resolveLanguage(lang);
            if (name) names.push(name);
          }
          await highlighter.loadLanguage(...names);
        },
        codeToHast(code, options) {
          const lang = resolveLanguage(options.lang);
          if (lang === undefined)
            throw new Error(
              `Unknown language "${options.lang}" in a code block. Correct it, or set \`fallbackLanguage: 'text'\`.`,
            );
          return highlighter!.codeToHast(code, { ...options, lang });
        },
      };
    },
    { ...rest, transformers: [...transformers, ...extra] },
  );
}

async function loadTheme(input: ThemeInput): Promise<Theme> {
  if (typeof input !== 'string') return input;
  const load = themeLoaders[input];
  if (!load) throw new Error(`[Fumadocs] Highlights has no theme named "${input}".`);
  return (await load()).default;
}

function transformerAddLanguage(): ShikiTransformer {
  return {
    name: 'rehype-shiki:code-language-class',
    code(node) {
      this.addClassToHast(node, `language-${this.options.lang}`);
      return node;
    },
  };
}

export { transformerIcon, transformerTab, type CodeBlockIcon } from './rehype-code.core';

import type { Root } from 'hast';
import type { Transformer } from 'unified';
import type { ShikiTransformer } from '@shikijs/types';
import { isSupportedLanguage } from '@pierre/highlights/core';
import { createHighlights, type HighlightsOptions } from '@/highlight/highlights';
import * as base from './rehype-code.core';

export type RehypeCodeOptions = Omit<HighlightsOptions, 'transformers'> &
  base.RehypeCodeFromHighlighterOptions & {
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

export const rehypeCodeDefaultOptions: RehypeCodeOptions = {
  themes: {
    light: 'github-light',
    dark: 'github-dark',
  },
  defaultColor: false,
  ...base.rehypeCodeDefaultOptions(),
};

/**
 * Highlight code blocks with Highlights, from the options of Shiki.
 */
export function rehypeCode(options?: Partial<RehypeCodeOptions>): Transformer<Root, Root> {
  const {
    themes,
    theme,
    defaultColor,
    cssVariablePrefix,
    tokenizeMaxLineLength,
    langs,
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

  const customLangs = new Set<string>();
  if (langs) {
    for (const item of langs) {
      for (const alias of Object.keys(item.aliases)) {
        customLangs.add(alias.toLowerCase());
      }
    }
  }

  function resolveLanguage(lang: string): string | undefined {
    lang = langAlias?.[lang] ?? lang;
    return customLangs.has(lang.toLowerCase()) || isSupportedLanguage(lang)
      ? lang
      : fallbackLanguage;
  }

  return base.rehypeCodeFromHighlighter(
    ({ transformers }) => {
      const highlighter = createHighlights({
        ...(theme !== undefined ? { theme } : { themes }),
        defaultColor,
        cssVariablePrefix,
        tokenizeMaxLineLength,
        langs,
        transformers,
      });

      return {
        async loadLanguage(...names) {
          const resolved: string[] = [];
          for (const name of names) {
            const lang = resolveLanguage(name);
            if (lang) resolved.push(lang);
          }
          await highlighter.loadLanguage(...resolved);
        },
        codeToHast(code, codeOptions) {
          const lang = resolveLanguage(codeOptions.lang);
          if (lang === undefined)
            throw new Error(
              `Unknown language "${codeOptions.lang}" in a code block. Correct it, or set \`fallbackLanguage: 'text'\`.`,
            );
          return highlighter.codeToHast(code, { ...codeOptions, lang });
        },
      };
    },
    { ...rest, transformers: [...transformers, ...extra] },
  );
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

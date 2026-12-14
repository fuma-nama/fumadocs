import type { Root } from 'hast';
import type { Transformer } from 'unified';
import type { ShikiTransformer } from '@shikijs/types';
import { createHighlights, type HighlightsOptions } from '@/highlight/highlights';
import * as base from './rehype-code.core';

export type RehypeCodeOptions = base.RehypeCodeFromHighlighterOptions &
  Omit<HighlightsOptions, 'shikiTransformers'> & {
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

  let isSupportedLanguage: ((lang: string) => boolean) | undefined;

  // the languages of code blocks, with the language options of Shiki
  function resolve(lang: string): string | undefined {
    lang = langAlias?.[lang] ?? lang;
    return isSupportedLanguage!(lang) ? lang : fallbackLanguage;
  }

  return base.rehypeCodeFromHighlighter(
    ({ transformers }) => {
      const highlighter = createHighlights({
        themes,
        theme,
        defaultColor,
        shikiTransformers: transformers,
      });

      return {
        async loadLanguage(...langs) {
          isSupportedLanguage ??= (await import('@pierre/highlights/core')).isSupportedLanguage;
          const names: string[] = [];
          for (const lang of langs) {
            const name = resolve(lang);
            if (name) names.push(name);
          }
          await highlighter.loadLanguage(...names);
        },
        codeToHast(code, options) {
          const lang = resolve(options.lang);
          if (lang === undefined)
            throw new Error(
              `Unknown language "${options.lang}" in a code block. Correct it, or set \`fallbackLanguage: 'text'\`.`,
            );
          return highlighter.codeToHast(code, { ...options, lang });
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

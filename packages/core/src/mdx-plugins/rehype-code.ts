import type { Root } from 'hast';
import type { Transformer } from 'unified';
import type { ShikiTransformer } from '@shikijs/types';
import { createHighlights, type HighlightsOptions } from '@/highlight/highlights';
import * as base from './rehype-code.core';

export type RehypeCodeOptions = base.RehypeCodeFromHighlighterOptions &
  Omit<HighlightsOptions, 'shikiTransformers' | 'fallbackLanguage'> & {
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

  return base.rehypeCodeFromHighlighter(
    ({ transformers }) =>
      createHighlights({
        themes,
        theme,
        defaultColor,
        langAlias,
        fallbackLanguage: fallbackLanguage ?? false,
        shikiTransformers: transformers,
      }),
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

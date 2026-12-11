import type { Root } from 'hast';
import type { Transformer } from 'unified';
import type { HighlighterCore, ShikiTransformer } from 'shiki';
import { defaultShikiFactory, wasmShikiFactory } from '@/highlight/shiki/full';
import { createShikiHighlighter } from '@/highlight/shiki';
import * as base from './rehype-code.core';

export type RehypeCodeOptions = base.RehypeCodeOptionsCommon & {
  /**
   * The regex engine to use.
   *
   * @defaultValue 'js'
   */
  engine?: 'js' | 'oniguruma';
};

export const rehypeCodeDefaultOptions: RehypeCodeOptions = {
  engine: 'js',
  ...base.rehypeCodeDefaultOptions(),
};

async function initTransformer(_options?: Partial<RehypeCodeOptions>) {
  const {
    engine,
    langAlias,
    langs,
    lazy = true,
    tab,
    addLanguageClass,
    fallbackLanguage,
    icon,
    transformers = [],
    defaultLanguage,
    stripEndNewline,
    parseMetaString,
    filterMetaString,
    inline,
    cache,
    onError,
    tokens,
    ...shikiOptions
  }: RehypeCodeOptions = {
    ...rehypeCodeDefaultOptions,
    ..._options,
  };
  const factory = engine === 'oniguruma' ? wasmShikiFactory : defaultShikiFactory;
  let highlighter: HighlighterCore;
  if (langAlias) {
    // TODO: When newer Shiki supported it, register lang alias dynamically instead of creating new instance
    highlighter = await factory.init({ langAlias });
  } else {
    highlighter = await factory.getOrInit();
  }

  const [{ isSpecialLang }] = await Promise.all([
    import('shiki/core'),
    (langs || !lazy) &&
      highlighter.loadLanguage(
        ...((langs ?? Object.keys(highlighter.getBundledLanguages())) as never[]),
      ),
  ]);

  const extra: ShikiTransformer[] = [];
  if (tab !== false) extra.push(base.transformerTab());
  if (addLanguageClass) extra.push(transformerAddLanguage());

  return base.rehypeCodeFromHighlighter(
    ({ transformers }) => {
      const shiki = createShikiHighlighter(highlighter, {
        ...shikiOptions,
        fallbackLanguage,
        transformers,
      });
      if (fallbackLanguage) return shiki;

      return {
        ...shiki,
        codeToHast(code, options) {
          // without a fallback language, unknown languages fail like in Shiki
          if (!isSpecialLang(options.lang)) {
            try {
              highlighter.getLanguage(options.lang);
            } catch (error) {
              throw new Error(
                `Unknown language "${options.lang}" in a code block. Correct it, or set \`fallbackLanguage: 'plaintext'\` in the Rehype Code options.`,
                { cause: error },
              );
            }
          }
          return shiki.codeToHast(code, options);
        },
      };
    },
    {
      transformers: [...transformers, ...extra],
      icon,
      defaultLanguage,
      stripEndNewline,
      parseMetaString,
      filterMetaString,
      inline,
      cache,
      onError,
      tokens,
    },
  );
}

export function rehypeCode(options?: Partial<RehypeCodeOptions>): Transformer<Root, Root> {
  const transformer = initTransformer(options);

  return async (tree, file) => {
    await (
      await transformer
    )(tree, file, () => undefined);
  };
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

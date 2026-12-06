'use client';
import {
  Children,
  type ComponentProps,
  type FC,
  type ReactElement,
  type ReactNode,
  useMemo,
} from 'react';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { remarkGfm } from 'fumadocs-core/mdx-plugins/remark-gfm';
import { toJsx, type ToJsxOptions } from 'fumadocs-core/utils/hast-to-jsx';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import { Heading } from 'fumadocs-ui/components/heading';
import {
  createDynamicCodeBlock,
  type DynamicCodeblockProps,
} from 'fumadocs-ui/components/dynamic-codeblock.core';
import type { Highlighter } from 'fumadocs-core/highlight';
import { createShikiHighlighter, type ShikiFactory } from 'fumadocs-core/highlight/shiki';
import type { BundledTheme, CodeOptionsThemes, CodeToHastOptionsCommon } from 'shiki';

export type CodeBlockProps = Omit<DynamicCodeblockProps, 'highlighter' | 'options'>;
export type ShikiOptions = Omit<CodeToHastOptionsCommon, 'lang'> & CodeOptionsThemes<BundledTheme>;

export const defaultShikiOptions: ShikiOptions = {
  themes: { light: 'github-light', dark: 'github-dark' },
};

export function resolveHighlighter({
  highlighter,
  shiki,
  shikiOptions = defaultShikiOptions,
}: {
  highlighter?: Highlighter;
  shiki?: ShikiFactory;
  shikiOptions?: ShikiOptions;
}): Highlighter {
  if (highlighter) return highlighter;
  if (!shiki) throw new Error('[Fumadocs] pass a `highlighter` for code blocks');

  return createShikiHighlighter(() => shiki.getOrInit(), { defaultColor: false, ...shikiOptions });
}

/** components an API page renders its content through */
export interface PageComponents {
  Markdown: FC<{ md: string }>;
  CodeBlock: FC<CodeBlockProps>;
  Heading: FC<ComponentProps<'h1'> & { id: string; depth: number }>;
}

/**
 * The default Markdown, code block and heading components of API pages.
 *
 * Markdown is rendered with Remark, its code blocks go through {@link PageComponents}.
 */
export function createPageComponents({
  highlighter,
  components,
}: {
  highlighter: Highlighter;
  /** replace the default components */
  components: Partial<PageComponents>;
}): PageComponents {
  const CodeBlock = components.CodeBlock ?? createDynamicCodeBlock({ highlighter });

  let render: ReturnType<typeof createRenderer>;

  return {
    CodeBlock,
    Markdown:
      components.Markdown ??
      (({ md }) =>
        useMemo(() => {
          render ??= createRenderer(CodeBlock);

          return render(md);
        }, [md])),
    Heading:
      components.Heading ??
      (({ depth, ...props }) => <Heading as={`h${depth}` as 'h1'} {...props} />),
  };
}

function createRenderer(CodeBlock: FC<CodeBlockProps>) {
  function Pre(props: ComponentProps<'pre'>) {
    const code = Children.only(props.children) as ReactElement;
    const codeProps = code.props as ComponentProps<'code'>;
    const content = codeProps.children;
    if (typeof content !== 'string') return null;

    const lang =
      codeProps.className
        ?.split(' ')
        .find((v) => v.startsWith('language-'))
        ?.slice('language-'.length) ?? 'text';

    return <CodeBlock lang={lang} code={content.trimEnd()} />;
  }

  const options: ToJsxOptions = { components: { ...defaultMdxComponents, img: 'img', pre: Pre } };
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype);

  return (md: string): ReactNode => toJsx(processor.runSync(processor.parse(md)), options);
}

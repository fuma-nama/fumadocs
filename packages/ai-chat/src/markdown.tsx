'use client';
import { CodeBlock, Pre as CodePre } from 'fumadocs-ui/components/codeblock';
import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock.core';
import type { Highlighter } from 'fumadocs-core/highlight';
import { createHighlights } from 'fumadocs-core/highlight/highlights';
import githubLight from '@pierre/highlights/themes/github-light';
import githubDark from '@pierre/highlights/themes/github-dark';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { Element, ElementContent, Root } from 'hast';
import { type Components, toJsx } from 'fumadocs-core/utils/hast-to-jsx';
import { type ComponentProps, createContext, memo, use, useState } from 'react';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import remend from 'remend';
import { unified } from 'unified';

// the themes are imported here, so CLI installs add `@pierre/highlights`, an optional peer of `fumadocs-core` 16
const defaultHighlighter = createHighlights({ themes: { light: githubLight, dark: githubDark } });
const HighlighterContext = createContext<Highlighter>(defaultHighlighter);
const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype);
const streamProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeWords);

const components: Partial<Components> = {
  ...defaultMdxComponents,
  pre: Pre,
  img: 'img',
};
// code is highlighted once its block settles
const liveComponents: Partial<Components> = { ...components, pre: LivePre };

/**
 * An answer in Markdown. While `live`, only its last block re-renders, with unclosed syntax completed.
 */
export function Markdown({
  text,
  live,
  highlighter = defaultHighlighter,
}: {
  text: string;
  live: boolean;
  highlighter?: Highlighter;
}) {
  const blocks = splitBlocks(text);

  return (
    <HighlighterContext value={highlighter}>
      <div className="prose prose-sm prose-no-margin">
        {blocks.map((block, i) => (
          <Block
            key={i}
            text={
              live && i === blocks.length - 1 ? remend(block, { linkMode: 'text-only' }) : block
            }
            live={live && i === blocks.length - 1}
          />
        ))}
      </div>
    </HighlighterContext>
  );
}

const Block = memo(function Block({ text, live }: { text: string; live: boolean }) {
  // only words that stream in fade, a chat from history renders plain text
  const [streamed] = useState(live);
  const p = streamed ? streamProcessor : processor;

  return toJsx(p.runSync(p.parse(text)), { components: live ? liveComponents : components });
});

const listItem = /^(?:[-*+]|\d{1,9}[.)])\s/;

/** top-level blocks split at blank lines, a block continues through code fences, indented lines and list items */
export function splitBlocks(text: string): string[] {
  const blocks: string[] = [];
  let block = '';
  let fence: string | undefined;
  let blank = false;
  let inList = false;

  for (const line of text.split('\n')) {
    if (fence) {
      block += `\n${line}`;
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line)?.[1];
      if (close && close[0] === fence[0] && close.length >= fence.length) fence = undefined;
      continue;
    }

    if (line.trim().length === 0) {
      blank = true;
      continue;
    }

    const indented = /^\s/.test(line);
    if (block.length === 0) {
      block = line;
    } else if (blank && !indented && !(inList && listItem.test(line))) {
      blocks.push(block);
      block = line;
    } else {
      block += blank ? `\n\n${line}` : `\n${line}`;
    }

    if (!indented) inList = listItem.test(line);
    blank = false;
    fence = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
  }

  if (block.length > 0) blocks.push(block);
  return blocks;
}

function Pre({ children }: ComponentProps<'pre'>) {
  const highlighter = use(HighlighterContext);
  const code = codeOf(children);
  if (!code) return null;
  const lang = /language-(\S+)/.exec(code.className ?? '')?.[1] ?? 'text';

  return <DynamicCodeBlock highlighter={highlighter} lang={lang} code={code.children.trimEnd()} />;
}

function LivePre({ children }: ComponentProps<'pre'>) {
  const code = codeOf(children);
  if (!code) return null;

  return (
    <CodeBlock className="my-0">
      <CodePre>
        <code>{code.children.trimEnd()}</code>
      </CodePre>
    </CodeBlock>
  );
}

function codeOf(children: unknown) {
  const props = (children as { props?: ComponentProps<'code'> } | undefined)?.props;
  if (typeof props?.children === 'string') return props as { children: string; className?: string };
}

function rehypeWords() {
  const split = (parent: Root | Element) => {
    for (let i = 0; i < parent.children.length; i++) {
      const node = parent.children[i];
      if (node.type === 'element' && node.tagName !== 'pre') split(node);
      if (node.type !== 'text') continue;

      const words: ElementContent[] = [];
      for (const word of node.value.split(/(?=\s)/)) {
        if (word.length === 0) continue;
        words.push({
          type: 'element',
          tagName: 'span',
          properties: { className: ['motion-safe:animate-fd-fade-in'] },
          children: [{ type: 'text', value: word }],
        });
      }

      parent.children.splice(i, 1, ...words);
      i += words.length - 1;
    }
  };

  return (tree: Root) => split(tree);
}

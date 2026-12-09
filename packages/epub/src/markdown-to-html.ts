import type { Transformer } from 'unified';
import type { Element, Root } from 'hast';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { remark } from 'remark';
import { remarkHeading } from 'fumadocs-core/mdx-plugins/remark-heading';
import { resolveImageSrc } from './image-resolver';

const processor = remark()
  .use(remarkGfm)
  .use(remarkHeading, { generateToc: false })
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeEpub)
  .use(rehypeStringify, { allowDangerousHtml: true });

declare module 'vfile' {
  export interface DataMap {
    pageDir: string;
    publicDir: string;
    /** the href of a link in the book, `undefined` to keep it */
    resolveLink?: (href: string) => string | undefined;
  }
}

/**
 * Adapt chapters to the book on HTML, where inline and reference-style Markdown are the same element
 */
function rehypeEpub(): Transformer<Root, Root> {
  return (tree, file) => {
    const { pageDir, publicDir, resolveLink } = file.data;
    if (!pageDir || !publicDir) return;

    const visit = (parent: Root | Element) => {
      for (let i = 0; i < parent.children.length; i++) {
        const node = parent.children[i];
        if (node.type !== 'element') continue;

        if (node.tagName === 'img' && typeof node.properties.src === 'string') {
          const resolved = resolveImageSrc(node.properties.src, pageDir, publicDir);
          if (resolved) node.properties.src = resolved;
          else parent.children.splice(i--, 1);
          continue;
        }

        // the book's HTML drops the state of form controls, a task shows it as text
        if (node.tagName === 'input' && node.properties.type === 'checkbox') {
          parent.children[i] = { type: 'text', value: node.properties.checked ? '[x]' : '[ ]' };
          continue;
        }

        if (node.tagName === 'a' && typeof node.properties.href === 'string' && resolveLink) {
          node.properties.href = resolveLink(node.properties.href) ?? node.properties.href;
        }

        visit(node);
      }
    };
    visit(tree);
  };
}

/**
 * Convert markdown string to HTML suitable for EPUB chapters.
 * Uses unified pipeline: remark-parse -> remark-gfm -> remark-rehype -> rehype-stringify
 */
export async function markdownToHtml(
  markdown: string,
  pageDir: string,
  publicDir: string,
  resolveLink?: (href: string) => string | undefined,
): Promise<string> {
  const result = await processor.process({
    value: markdown,
    data: {
      pageDir,
      publicDir,
      resolveLink,
    },
  });
  return String(result);
}

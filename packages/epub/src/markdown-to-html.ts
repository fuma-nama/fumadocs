import type { Transformer } from 'unified';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import type { Root, RootContent } from 'mdast';
import { remark } from 'remark';
import { resolveImageSrc } from './image-resolver';

const processor = remark()
  .use(remarkGfm)
  .use(remarkResolveImg)
  .use(remarkStaticTasks)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeStringify, { allowDangerousHtml: true });

declare module 'vfile' {
  export interface DataMap {
    pageDir: string;
    publicDir: string;
  }
}

function remarkStaticTasks(): Transformer<Root> {
  return (tree) => {
    const visit = (node: Root | RootContent) => {
      if ('children' in node) node.children.forEach(visit);
      if (node.type !== 'listItem' || typeof node.checked !== 'boolean') return;

      // The EPUB generator strips the checked state from HTML form controls.
      const marker = { type: 'text' as const, value: node.checked ? '[x] ' : '[ ] ' };
      const first = node.children[0];
      if (first?.type === 'paragraph') first.children.unshift(marker);
      else node.children.unshift({ type: 'paragraph', children: [marker] });
      node.checked = null;
    };

    visit(tree);
  };
}

function remarkResolveImg(): Transformer<Root, Root> {
  return (tree, file) => {
    const { pageDir, publicDir } = file.data;
    if (!pageDir || !publicDir) return;

    const visit = (parent: Root | RootContent) => {
      if (!('children' in parent)) return;
      for (let i = 0; i < parent.children.length; i++) {
        const node = parent.children[i];
        if (node.type !== 'image') {
          visit(node);
          continue;
        }

        const resolved = resolveImageSrc(node.url, pageDir, publicDir);
        if (resolved) node.url = resolved;
        else parent.children.splice(i--, 1);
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
): Promise<string> {
  const result = await processor.process({
    value: markdown,
    data: {
      pageDir,
      publicDir,
    },
  });
  return String(result);
}

import { rehypeCode } from 'fumadocs-core/mdx-plugins/rehype-code';
import { rehypeToc } from 'fumadocs-core/mdx-plugins/rehype-toc';
import { remarkGfm } from 'fumadocs-core/mdx-plugins/remark-gfm';
import { remarkHeading } from 'fumadocs-core/mdx-plugins/remark-heading';
import { remarkStructure, type StructuredData } from 'fumadocs-core/mdx-plugins/remark-structure';
import type { TOCItemType } from 'fumadocs-core/toc';
import { toJsx, type Components } from 'fumadocs-core/utils/hast-to-jsx';
import { Accordion, Accordions } from 'fumadocs-ui/components/accordion';
import type { Element, Root as HastRoot, RootContent as HastContent } from 'hast';
import type { Blockquote, Nodes, Root, RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { posix } from 'node:path';
import type { ReactNode } from 'react';
import { remark } from 'remark';
import remarkRehype from 'remark-rehype';
import type { PluggableList } from 'unified';
import { VFile } from 'vfile';
import type { CreateLinearOptions } from './source';

const defaultComponents = { Accordions, Accordion };

export interface LinearPageLoaded {
  structuredData: StructuredData;
  render: (components?: Partial<Components & typeof defaultComponents>) => {
    body: ReactNode;
    toc: TOCItemType[];
  };
}

/** a page compiled once, rendered with its files served from `fileRoute` */
export type CompiledPage = (fileRoute: string) => LinearPageLoaded;

/** a published document, by its `slugId` */
export interface DocumentLink {
  path: string;
  title: string;
}

/** a URL of a file uploaded to Linear, the first group is its path */
export const uploadUrls = /https:\/\/uploads\.linear\.app\/([^\s"'<>()[\]?#]+)[^\s"'<>()[\]]*/g;
const uploadUrl = new RegExp(`^${uploadUrls.source}$`);

export function createCompiler({
  remarkPlugins = [],
  rehypePlugins = [],
  rehypeCodeOptions,
}: Omit<CreateLinearOptions, 'client' | 'fileRoute'>) {
  const highlight: PluggableList =
    rehypeCodeOptions === false ? [] : [[rehypeCode, rehypeCodeOptions]];
  const processor = remark()
    .use(remarkGfm)
    .use(remarkHeading, { generateToc: false })
    .use(remarkPlugins)
    .use(remarkStructure)
    .use(remarkRehype)
    .use(highlight)
    .use(rehypePlugins)
    .use(rehypeToc, { exportToc: { as: 'data' } });

  return async function compile(
    content: string,
    path: string,
    documents: Map<string, DocumentLink>,
  ): Promise<CompiledPage> {
    const file = new VFile(content);
    const mdast = processor.parse(file);
    toCollapsibles(mdast);
    linkDocuments(mdast, path, documents);
    const tree = await processor.run(mdast, file);
    const { structuredData = { headings: [], contents: [] }, rehypeToc: toc = [] } = file.data;

    const files: { element: Element; property: string; path: string }[] = [];
    collectFiles(tree, files);

    return (fileRoute) => ({
      structuredData,
      render(custom) {
        for (const { element, property, path } of files) {
          element.properties[property] = `${fileRoute}?${new URLSearchParams({ path })}`;
        }

        const components = { ...defaultComponents, ...custom };
        return {
          body: toJsx(tree, { components }),
          toc: toc.map((item) => ({
            url: item.url,
            depth: item.depth,
            title: toJsx({ type: 'root', children: item.title.children }, { components }),
          })),
        };
      },
    });
  };
}

/** `+++ Title` to `+++`: a collapsible section, the sections in a row form a group of accordions */
function toCollapsibles(tree: Root) {
  const out: RootContent[] = [];
  const stack = [out];

  for (const node of tree.children) {
    const parent = stack[stack.length - 1];
    const first = node.type === 'paragraph' ? node.children[0] : undefined;

    if (first?.type === 'text' && node.type === 'paragraph') {
      if (first.value === '+++' && node.children.length === 1 && stack.length > 1) {
        stack.pop();
        continue;
      }

      if (first.value.startsWith('+++ ')) {
        const title = toString(node).slice(4);
        const section: Blockquote = {
          type: 'blockquote',
          data: {
            hName: 'Accordion',
            hProperties: { title },
            structuredData: { contents: [{ heading: undefined, content: title }] },
          },
          children: [],
        };
        const last = parent[parent.length - 1];
        if (last?.type === 'blockquote' && last.data?.hName === 'Accordions') {
          last.children.push(section);
        } else {
          parent.push({ type: 'blockquote', data: { hName: 'Accordions' }, children: [section] });
        }
        stack.push(section.children);
        continue;
      }
    }

    parent.push(node);
  }

  tree.children = out;
}

/** links to published documents become relative paths, like links between files */
function linkDocuments(node: Nodes, path: string, documents: Map<string, DocumentLink>) {
  if (node.type === 'link' && URL.canParse(node.url)) {
    const url = new URL(node.url);
    const [, , type, name] = url.pathname.split('/');
    const target =
      url.hostname === 'linear.app' && type === 'document' && name
        ? documents.get(name.slice(name.lastIndexOf('-') + 1))
        : undefined;

    if (target) {
      // a mention is the URL alone, Linear shows the title of the document
      const [text] = node.children;
      if (node.children.length === 1 && text.type === 'text' && text.value === node.url) {
        node.children = [{ type: 'text', value: target.title }];
      }
      const href = posix.relative(posix.dirname(path), target.path);
      node.url = (href.startsWith('../') ? href : `./${href}`) + url.hash;
    }
  }

  if ('children' in node) {
    for (const child of node.children) linkDocuments(child, path, documents);
  }
}

function collectFiles(
  node: HastRoot | HastContent,
  out: { element: Element; property: string; path: string }[],
) {
  if (node.type === 'element') {
    const property = node.tagName === 'img' ? 'src' : node.tagName === 'a' ? 'href' : undefined;
    const value = property && node.properties[property];
    const match = typeof value === 'string' ? uploadUrl.exec(value) : null;
    if (property && match) out.push({ element: node, property, path: match[1] });
  }

  if ('children' in node) {
    for (const child of node.children) collectFiles(child, out);
  }
}

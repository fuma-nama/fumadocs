import type * as PageTree from 'fumadocs-core/page-tree';
import type { TOCItemType } from 'fumadocs-core/toc';
import { usePathname } from 'fumadocs-core/framework';
import { createContext, type FC, type ReactNode, use } from 'react';

/** the body of a preview's page, rendered on the server by the frame's route */
export const PreviewContent = createContext<ReactNode>(null);

function findPage(nodes: PageTree.Node[], url: string): PageTree.Item | undefined {
  for (const node of nodes) {
    if (node.type === 'page' && node.url === url) return node;
    if (node.type === 'folder') {
      const result = findPage(node.children, url);
      if (result) return result;
    }
  }
}

const toc: TOCItemType[] = [
  { title: 'Introduction', url: '#introduction', depth: 2 },
  { title: 'Installation', url: '#installation', depth: 2 },
  { title: 'Usage', url: '#usage', depth: 2 },
  { title: 'Configuration', url: '#configuration', depth: 3 },
  { title: 'Deployment', url: '#deployment', depth: 2 },
];

/** the page components of a layout */
interface PageComponents {
  DocsPage: FC<{ toc?: TOCItemType[]; children?: ReactNode }>;
  DocsTitle: FC<{ children?: ReactNode }>;
  DocsDescription: FC<{ children?: ReactNode }>;
  DocsBody: FC<{ children?: ReactNode }>;
}

/** the page of tree at the current pathname */
export function DemoPage({
  tree,
  components: { DocsPage, DocsTitle, DocsDescription, DocsBody },
}: {
  tree: PageTree.Root;
  components: PageComponents;
}) {
  const page = findPage(tree.children, usePathname());

  return (
    <DocsPage toc={toc}>
      <DocsTitle>{page?.name ?? 'Not Found'}</DocsTitle>
      <DocsDescription>{page?.description ?? 'This page is not in the page tree.'}</DocsDescription>
      <DocsBody>{use(PreviewContent)}</DocsBody>
    </DocsPage>
  );
}

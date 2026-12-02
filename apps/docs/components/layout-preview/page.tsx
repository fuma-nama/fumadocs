import type * as PageTree from 'fumadocs-core/page-tree';
import type { TOCItemType } from 'fumadocs-core/toc';
import { Callout } from 'fumadocs-ui/components/callout';
import { CodeBlock, Pre } from 'fumadocs-ui/components/codeblock';
import { Card, Cards } from 'fumadocs-ui/components/card';
import { Heading } from 'fumadocs-ui/components/heading';
import { Tab, Tabs } from 'fumadocs-ui/components/tabs';
import { Palette, Rocket } from 'lucide-react';
import { usePathname } from 'fumadocs-core/framework';
import { type ComponentProps, type FC, lazy, type ReactNode, Suspense } from 'react';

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
      <DocsBody>
        <DemoContent />
      </DocsBody>
    </DocsPage>
  );
}

const usage = `import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { source } from '@/lib/source';

export default function Layout({ children }) {
  return <DocsLayout tree={source.getPageTree()}>{children}</DocsLayout>;
}`;

/**
 * The highlighter is most of a preview's code, and its blocks start below the frame's fold: they
 * show their code plain until they come within half a frame of it. The root is the frame's own
 * document, as the frame clips the page's viewport and its margin.
 */
let approach = () => {};
const near =
  typeof window === 'undefined'
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        approach = resolve;
      });

const DynamicCodeBlock = lazy(async () => {
  await near;
  return { default: (await import('@/components/dynamic-codeblock')).DynamicCodeBlock };
});

function Code(props: ComponentProps<typeof DynamicCodeBlock>) {
  return (
    <Suspense
      fallback={
        <CodeBlock {...props.codeblock} className="my-0">
          <Pre>
            <code>{props.code}</code>
          </Pre>
        </CodeBlock>
      }
    >
      <DynamicCodeBlock {...props} />
    </Suspense>
  );
}

function watch(element: HTMLElement | null) {
  if (!element) return;
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      approach();
    },
    { root: document, rootMargin: '50% 0px' },
  );
  observer.observe(element);
  return () => observer.disconnect();
}

function DemoContent() {
  return (
    <>
      <Heading as="h2" id="introduction">
        Introduction
      </Heading>
      <p>
        This is a live preview of the layout. Open the pages in sidebar, search for content, or
        switch the theme, it works like your docs site.
      </p>
      <Cards>
        <Card
          icon={<Rocket />}
          title="Quick Start"
          description="Create your first docs site in minutes."
        />
        <Card
          icon={<Palette />}
          title="Themes"
          description="Customize the colors and the look of your site."
        />
      </Cards>
      <Heading as="h2" id="installation">
        Installation
      </Heading>
      <p ref={watch}>Install the packages with your package manager:</p>
      <Tabs items={['npm', 'pnpm', 'yarn']}>
        <Tab value="npm">
          <Code lang="bash" code="npm i fumadocs-ui fumadocs-core" />
        </Tab>
        <Tab value="pnpm">
          <Code lang="bash" code="pnpm add fumadocs-ui fumadocs-core" />
        </Tab>
        <Tab value="yarn">
          <Code lang="bash" code="yarn add fumadocs-ui fumadocs-core" />
        </Tab>
      </Tabs>
      <Heading as="h2" id="usage">
        Usage
      </Heading>
      <p>
        Wrap your pages with the layout, it takes a page tree which is generated from your content
        files.
      </p>
      <Code lang="tsx" code={usage} codeblock={{ title: 'app/docs/layout.tsx' }} />
      <p>
        Navigation items, including the sidebar and layout tabs, highlight the active page. Layout
        tabs show the content of one root folder at a time.
      </p>
      <Heading as="h3" id="configuration">
        Configuration
      </Heading>
      <p>
        Every layout accepts options for the navbar, the theme switch and the search toggle. Options
        specific to a layout are listed on its page.
      </p>
      <Callout title="Good to know">
        For full control over the UI, install the layout with Fumadocs CLI and edit the components
        directly.
      </Callout>
      <Heading as="h2" id="deployment">
        Deployment
      </Heading>
      <p>
        Your docs site is a normal React.js app, deploy it like other apps of your framework. Static
        export is supported when your framework supports it.
      </p>
    </>
  );
}

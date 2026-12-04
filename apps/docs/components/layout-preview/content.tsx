import { Callout } from 'fumadocs-ui/components/callout';
import { Card, Cards } from 'fumadocs-ui/components/card';
import { Heading } from 'fumadocs-ui/components/heading';
import { Tab, Tabs } from 'fumadocs-ui/components/tabs';
import { buttonVariants } from 'fumadocs-ui/components/ui/button';
import { ComponentIcon, Palette, Rocket, Search, Server, Terminal, Zap } from 'lucide-react';
import { ServerCodeBlock } from '@/components/server-codeblock';
import { cn } from '@/lib/cn';

const usage = `import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { source } from '@/lib/source';

export default function Layout({ children }) {
  return <DocsLayout tree={source.getPageTree()}>{children}</DocsLayout>;
}`;

/** the body of the docs layouts' page */
export function DocsContent() {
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
      <p>Install the packages with your package manager:</p>
      <Tabs items={['npm', 'pnpm', 'yarn']}>
        <Tab value="npm">
          <ServerCodeBlock lang="bash" code="npm i fumadocs-ui fumadocs-core" />
        </Tab>
        <Tab value="pnpm">
          <ServerCodeBlock lang="bash" code="pnpm add fumadocs-ui fumadocs-core" />
        </Tab>
        <Tab value="yarn">
          <ServerCodeBlock lang="bash" code="yarn add fumadocs-ui fumadocs-core" />
        </Tab>
      </Tabs>
      <Heading as="h2" id="usage">
        Usage
      </Heading>
      <p>
        Wrap your pages with the layout, it takes a page tree which is generated from your content
        files.
      </p>
      <ServerCodeBlock lang="tsx" code={usage} codeblock={{ title: 'app/docs/layout.tsx' }} />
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

const features = [
  { icon: <Rocket />, title: 'Fast', description: 'Pages are rendered on the server by default.' },
  { icon: <Search />, title: 'Search', description: 'Find content with the built-in search.' },
  { icon: <ComponentIcon />, title: 'Components', description: 'Tabs, callouts, cards and more.' },
  { icon: <Server />, title: 'OpenAPI', description: 'Generate docs for your REST API.' },
  { icon: <Terminal />, title: 'CLI', description: 'Install components to customize them.' },
  { icon: <Zap />, title: 'Flexible', description: 'Works with your React.js framework.' },
];

/** the body of the home layout's page */
export function HomeContent() {
  return (
    <>
      <div className="flex flex-col items-center gap-4 px-4 pt-24 pb-16 text-center">
        <h1 className="text-4xl font-semibold">Build excellent docs sites</h1>
        <p className="max-w-lg text-fd-muted-foreground">
          This is a live preview of the layout, open the navigation menu, search for content, or
          switch the theme.
        </p>
        <div className="flex gap-2">
          <a
            href="https://fumadocs.dev/docs"
            target="_blank"
            rel="noreferrer noopener"
            className={cn(buttonVariants({ variant: 'primary' }), 'rounded-full px-4')}
          >
            Get Started
          </a>
          <a
            href="https://github.com/fuma-nama/fumadocs"
            target="_blank"
            rel="noreferrer noopener"
            className={cn(buttonVariants({ variant: 'secondary' }), 'rounded-full px-4')}
          >
            GitHub
          </a>
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-(--fd-layout-width) grid-cols-1 gap-3 px-4 pb-24 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((feature) => (
          <div
            key={feature.title}
            className="flex flex-col gap-1 rounded-xl border bg-fd-card p-4 text-sm [&_svg]:mb-2 [&_svg]:size-5 [&_svg]:text-fd-primary"
          >
            {feature.icon}
            <p className="font-medium">{feature.title}</p>
            <p className="text-fd-muted-foreground">{feature.description}</p>
          </div>
        ))}
      </div>
    </>
  );
}

import type { Framework, I18nInfo } from '@/project';
import { astroPagePaths, localeSegment } from '@/project/route';
import { sourceRef } from '@/features/utils';

export interface TemplateInput {
  static: boolean;
  i18n: I18nInfo | null;
  /** import specifier of `RootProvider` */
  provider: string;
  /** extra props of `RootProvider` */
  providerProps: string;
}

/** files relative to the base dir */
export type Template = (input: TemplateInput) => Record<string, string>;

const wrapper = (children: string) =>
  `<div className="flex flex-col min-h-screen">${children}</div>`;

const i18nConfig = (optionalLocale: boolean) => `import { defineI18n } from 'fumadocs-core/i18n';

export const i18n = defineI18n({
  defaultLanguage: 'en',
  languages: ['en', 'cn'],${optionalLocale ? "\n  hideLocale: 'default-locale'," : ''}
});
`;

const sharedConstants = `export const docsRoute = '/docs';
`;

const source = (i18n: boolean, client: boolean) => `import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';
import { docsRoute } from './shared';
${i18n ? "import { i18n } from '@/lib/i18n';\n" : ''}
const docs = defineDocs({
  dir: 'content/docs',
});
${client ? '\nexport const docsClient = docs.client();\n' : ''}
export const source = loader(docs.toFumadocsSource(), {
  baseUrl: docsRoute,${i18n ? '\n  i18n,' : ''}
});
`;

const layoutShared = (i18n: I18nInfo | null) =>
  i18n
    ? `import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { uiTranslations } from 'fumadocs-ui/i18n';
import { zhTW } from '@fumadocs/language/zh-tw';
import { i18n } from '@/lib/i18n';

export const translations = i18n.translations().extend(uiTranslations()).preset('cn', zhTW());

export function baseOptions(locale: string = i18n.defaultLanguage): BaseLayoutProps {
  return {
    nav: {
      title: 'My App',
      url: ${i18n.optionalLocale ? "locale === i18n.defaultLanguage ? '/' : `/${locale}`" : '`/${locale}`'},
    },
  };
}
`
    : `import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: 'My App',
    },
  };
}
`;

const mdx = `import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
`;

const search = (i18n: boolean) => `'use client';
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
} from 'fumadocs-ui/components/dialog/search';
import type { SharedProps } from 'fumadocs-ui/contexts/search';
import { useStaticSearch } from 'fumadocs-core/search/client';
${i18n ? "import { useI18n } from 'fumadocs-ui/contexts/i18n';\n" : ''}
export default function DefaultSearchDialog(props: SharedProps) {
${i18n ? '  const { locale } = useI18n();\n' : ''}  const search = useStaticSearch(${i18n ? '{ locale }' : ''});

  return (
    <SearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </SearchDialog>
  );
}
`;

function shared(input: TemplateInput, client = false): Record<string, string> {
  const i18n = input.i18n !== null;
  return {
    'lib/shared.ts': sharedConstants,
    'lib/source.ts': source(i18n, client),
    'lib/layout.shared.tsx': layoutShared(input.i18n),
    'components/mdx.tsx': mdx,
    ...(input.static ? { 'components/search.tsx': search(i18n) } : {}),
    ...(input.i18n ? { 'lib/i18n.ts': i18nConfig(input.i18n.optionalLocale) } : {}),
  };
}

const searchImport = (input: TemplateInput) =>
  input.static ? `import SearchDialog from '@/components/search';\n` : '';

/** imports of the root provider, with the i18n provider */
const providerImports = (input: TemplateInput) =>
  `import { RootProvider } from '${input.provider}';
${searchImport(input)}${
    input.i18n
      ? `import { i18nProvider } from 'fumadocs-ui/i18n';
import { translations } from '@/lib/layout.shared';
`
      : ''
  }`;

const i18nImport = "import { i18n } from '@/lib/i18n';\n";

const providerProps = (input: TemplateInput) =>
  `${input.i18n ? ' i18n={i18nProvider(translations, lang)}' : ''}${input.providerProps}`;

/** the docs page for React Router & TanStack Start, where MDX content is loaded lazily on client */
const clientContent = `function Content({
  path,
  title,
  description,
}: {
  path: string;
  title: string;
  description?: string;
}) {
  const page = docsClient.getPage(path);
  if (!page) throw new Error(\`unknown page: \${path}\`);

  const { toc } = use(page.load());
  const MDX = page.body;

  return (
    <DocsPage toc={toc}>
      <DocsTitle>{title}</DocsTitle>
      <DocsDescription>{description}</DocsDescription>
      <DocsBody>
        <MDX components={useMDXComponents()} />
      </DocsBody>
    </DocsPage>
  );
}`;

const searchRoute = {
  next: (input: TemplateInput) => `import { source } from '@/lib/source';
import { createFromSource } from 'fumadocs-core/search/server';
${input.static ? '\nexport const revalidate = false;\n' : ''}
export const { ${input.static ? 'staticGET: GET' : 'GET'} } = createFromSource(source);
`,
  waku: `import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '@/lib/source';

export const { GET } = createFromSource(source);
`,
};

export const templates: Record<Framework, Template> = {
  next: (input) => {
    const i18n = input.i18n !== null;
    // route group with `[lang]` segment for i18n
    const dir = i18n ? 'app/(docs)/[lang]' : 'app/(docs)';
    const route = i18n ? '/[lang]' : '';
    const lang = i18n ? ', params.lang' : '';

    return {
      ...shared(input),
      [`${dir}/layout.tsx`]: input.static
        ? `'use client';
${providerImports(input)}${i18n ? "import { use } from 'react';\n" : ''}
export default function Layout({ ${i18n ? 'params, ' : ''}children }: LayoutProps<'${route || '/'}'>) {
${i18n ? '  const { lang } = use(params);\n\n' : ''}  return (
    <RootProvider${providerProps(input)}>
      ${wrapper('{children}')}
    </RootProvider>
  );
}
`
        : `${providerImports(input)}
export default ${i18n ? 'async ' : ''}function Layout({ ${i18n ? 'params, ' : ''}children }: LayoutProps<'${route || '/'}'>) {
${i18n ? '  const { lang } = await params;\n\n' : ''}  return (
    <RootProvider${providerProps(input)}>
      ${wrapper('{children}')}
    </RootProvider>
  );
}
`,
      [`${dir}/docs/layout.tsx`]: `import { source } from '@/lib/source';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { baseOptions } from '@/lib/layout.shared';

export default ${i18n ? 'async ' : ''}function Layout({ ${i18n ? 'params, ' : ''}children }: LayoutProps<'${route}/docs'>) {
${i18n ? '  const { lang } = await params;\n\n' : ''}  return (
    <DocsLayout tree={source.getPageTree(${i18n ? 'lang' : ''})} {...baseOptions(${i18n ? 'lang' : ''})}>
      {children}
    </DocsLayout>
  );
}
`,
      [`${dir}/docs/[[...slug]]/page.tsx`]: `import { source } from '@/lib/source';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { notFound } from 'next/navigation';
import { getMDXComponents } from '@/components/mdx';
import type { Metadata } from 'next';
import { createRelativeLink } from 'fumadocs-ui/mdx';

export default async function Page(props: PageProps<'${route}/docs/[[...slug]]'>) {
  const params = await props.params;
  const page = source.getPage(params.slug${lang});
  if (!page) notFound();

  const { body: MDX, toc } = await page.data.load();

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
}

export async function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(props: PageProps<'${route}/docs/[[...slug]]'>): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug${lang});
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
  };
}
`,
      'app/api/search/route.ts': searchRoute.next(input),
    };
  },

  'react-router': (input) => {
    const i18n = input.i18n !== null;
    return {
      ...shared(input, true),
      'routes/docs/layout.tsx': `import { Outlet${i18n ? ', useParams' : ''} } from 'react-router';
${providerImports(input)}${i18n ? i18nImport : ''}
export default function Layout() {
${i18n ? '  const { lang = i18n.defaultLanguage } = useParams();\n\n' : ''}  return (
    <RootProvider${providerProps(input)}>
      ${wrapper('\n        <Outlet />\n      ')}
    </RootProvider>
  );
}
`,
      'routes/docs/page.tsx': `import type { Route } from './+types/page';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { docsClient, source } from '@/lib/source';
import { baseOptions } from '@/lib/layout.shared';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import { useMDXComponents } from '@/components/mdx';
import { use } from 'react';

export async function loader({ params }: Route.LoaderArgs) {
  const slugs = params['*'].split('/').filter((v) => v.length > 0);
  const page = source.getPage(slugs${i18n ? ', params.lang' : ''});
  if (!page) throw new Response('Not found', { status: 404 });

  return {
    path: page.path,
    title: page.data.title,
    description: page.data.description,
    url: page.url,
    pageTree: await source.serializePageTree(source.getPageTree(${i18n ? 'params.lang' : ''})),
  };
}

${clientContent.replace('<DocsPage toc={toc}>', '<DocsPage toc={toc}>\n      <title>{title}</title>\n      <meta name="description" content={description} />')}

export default function Page({ loaderData${i18n ? ', params' : ''} }: Route.ComponentProps) {
  const { pageTree, ...page } = useFumadocsLoader(loaderData);

  return (
    <DocsLayout {...baseOptions(${i18n ? 'params.lang' : ''})} tree={pageTree}>
      <Content {...page} />
    </DocsLayout>
  );
}
`,
      'routes/docs/search.ts': `import type { Route } from './+types/search';
import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '@/lib/source';

const server = createFromSource(source);

export async function loader(${input.static ? '' : '{ request }: Route.LoaderArgs'}) {
  return server.${input.static ? 'staticGET()' : 'GET(request)'};
}
`,
    };
  },

  'tanstack-start': (input) => {
    const seg = localeSegment('tanstack-start', input.i18n);
    const i18n = input.i18n !== null;
    return {
      ...shared(input, true),
      'routes/_docs.tsx': `import { createFileRoute, Outlet${i18n ? ', useParams' : ''} } from '@tanstack/react-router';
${providerImports(input)}${i18n ? i18nImport : ''}
export const Route = createFileRoute('/_docs')({
  component: Layout,
});

function Layout() {
${i18n ? '  const { lang = i18n.defaultLanguage } = useParams({ strict: false });\n\n' : ''}  return (
    <RootProvider${providerProps(input)}>
      ${wrapper('\n        <Outlet />\n      ')}
    </RootProvider>
  );
}
`,
      [`routes/_docs/${seg}docs/route.tsx`]: `import { createFileRoute, Outlet } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import { source } from '@/lib/source';
import { baseOptions } from '@/lib/layout.shared';

export const Route = createFileRoute('/_docs/${seg}docs')({
  component: Layout,
  loader: (${i18n ? '{ params }' : ''}) => serverLoader(${i18n ? '{ data: params.lang }' : ''}),
  // the page tree is the same for every page${i18n ? ' of a locale' : ''}, load it once
  staleTime: Infinity,
});

const serverLoader = createServerFn({
  method: 'GET',
})${i18n ? '\n  .validator((lang?: string) => lang)' : ''}
  .handler(async (${i18n ? '{ data: lang }' : ''}) => ({
    pageTree: await source.serializePageTree(source.getPageTree(${i18n ? 'lang' : ''})),
  }));

function Layout() {
${i18n ? '  const { lang } = Route.useParams();\n' : ''}  const { pageTree } = useFumadocsLoader(Route.useLoaderData());

  return (
    <DocsLayout {...baseOptions(${i18n ? 'lang' : ''})} tree={pageTree}>
      <Outlet />
    </DocsLayout>
  );
}
`,
      [`routes/_docs/${seg}docs/$.tsx`]: `import { createFileRoute, notFound } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { docsClient, source } from '@/lib/source';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { Suspense, use } from 'react';
import { useMDXComponents } from '@/components/mdx';

export const Route = createFileRoute('/_docs/${seg}docs/$')({
  component: Page,
  loader: async ({ params }) => {
    const data = await serverLoader({
      data: {
        slugs: params._splat?.split('/') ?? [],${i18n ? '\n        lang: params.lang,' : ''}
      },
    });
    await docsClient.getPage(data.path)?.preload();
    return data;
  },
});

const serverLoader = createServerFn({
  method: 'GET',
})
  .validator((params: { slugs: string[]${i18n ? '; lang?: string' : ''} }) => params)
  .handler(async ({ data: { slugs${i18n ? ', lang' : ''} } }) => {
    const page = source.getPage(slugs${i18n ? ', lang' : ''});
    if (!page) throw notFound();

    return {
      path: page.path,
      title: page.data.title,
      description: page.data.description,
    };
  });

${clientContent}

function Page() {
  const data = Route.useLoaderData();

  return (
    <Suspense>
      <Content {...data} />
    </Suspense>
  );
}
`,
      'routes/api/search.ts': `import { createFileRoute } from '@tanstack/react-router';
import { source } from '@/lib/source';
import { createFromSource } from 'fumadocs-core/search/server';

const server = createFromSource(source);

export const Route = createFileRoute('/api/search')({
  server: {
    handlers: {
      GET: ${input.static ? '() => server.staticGET()' : 'async ({ request }) => server.GET(request)'},
    },
  },
});
`,
    };
  },

  waku: (input) => {
    const i18n = input.i18n !== null;
    const page = `import { source } from '@/lib/source';
import type { PageProps } from 'waku/router';
import { unstable_notFound } from 'waku/router/server';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { getMDXComponents } from '@/components/mdx';
${i18n ? "import { DocsLayout } from 'fumadocs-ui/layouts/docs';\nimport { baseOptions } from '@/lib/layout.shared';\n" : ''}
export default async function Page({ slug${i18n ? ', lang' : ''} }: PageProps<'${i18n ? '/[lang]' : ''}/docs/[...slug]'>) {
  const page = source.getPage(slug${i18n ? ', lang' : ''});
  if (!page) unstable_notFound();

  const { body: MDX, toc } = await page.data.load();
  const content = (
    <DocsPage toc={toc}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
${
  i18n
    ? `
  // layouts don't receive the locale, render the docs layout here
  return (
    <DocsLayout {...baseOptions(lang)} tree={source.getPageTree(lang)}>
      {content}
    </DocsLayout>
  );`
    : `
  return content;`
}
}

export async function getConfig() {
  return {
    render: 'static',
    staticPaths: source.generateParams().map((item) => ${i18n ? '[item.lang, ...item.slug]' : 'item.slug'}),
  } as const;
}
`;

    return {
      ...shared(input),
      'pages/(docs)/_layout.tsx': i18n
        ? `import type { ReactNode } from 'react';
import { Provider } from '@/components/provider';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Provider>
      ${wrapper('{children}')}
    </Provider>
  );
}
`
        : `import type { ReactNode } from 'react';
${providerImports(input)}
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RootProvider${providerProps(input)}>
      ${wrapper('{children}')}
    </RootProvider>
  );
}
`,
      ...(i18n
        ? {
            'components/provider.tsx': `'use client';
import type { ReactNode } from 'react';
import { useRouter } from 'waku/router/client';
${providerImports(input)}${i18nImport}
export function Provider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const lang = router.path.split('/')[1] || i18n.defaultLanguage;

  return <RootProvider${providerProps(input)}>{children}</RootProvider>;
}
`,
            'pages/(docs)/[lang]/docs/[...slug].tsx': page,
          }
        : {
            'pages/(docs)/docs/_layout.tsx': `import type { ReactNode } from 'react';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { source } from '@/lib/source';
import { baseOptions } from '@/lib/layout.shared';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <DocsLayout {...baseOptions()} tree={source.getPageTree()}>
      {children}
    </DocsLayout>
  );
}
`,
            'pages/(docs)/docs/[...slug].tsx': page,
          }),
      'pages/_api/api/search.ts': searchRoute.waku,
    };
  },

  astro: (input) => {
    const i18n = input.i18n !== null;
    return {
      ...shared(input),
      'lib/source.ts': `import { getCollection } from 'astro:content';
import { loader } from 'fumadocs-core/source';
import { toFumadocsSource } from '@fumadocs/astro/source';
import { docsRoute } from './shared';
${i18n ? i18nImport : ''}
export const source = loader(
  toFumadocsSource(await getCollection('docs'), await getCollection('meta')),
  {
    baseUrl: docsRoute,${i18n ? '\n    i18n,' : ''}
  },
);
`,
      'components/mdx.tsx': `import defaultMdxComponents from 'fumadocs-ui/mdx';
${i18n ? "import { DynamicLink } from 'fumadocs-core/dynamic-link';\n" : ''}import { DocsBody } from 'fumadocs-ui/layouts/docs/page';
import type { MDXComponents } from 'mdx/types';
${i18n ? "import { ContentProvider, type ProviderProps } from '@/components/provider';\n" : ''}
export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,${i18n ? '\n    // links with the locale, like `/[lang]/docs`\n    DynamicLink,' : ''}
    ...components,
  } satisfies MDXComponents;
}

${
  i18n
    ? `// for the Fumadocs integration, \`wrapper\` receives the props of \`<Content />\`
export default getMDXComponents({
  wrapper: ({ children, ...props }: ProviderProps) => (
    <ContentProvider {...props}>
      <DocsBody>{children}</DocsBody>
    </ContentProvider>
  ),
});`
    : `// for the Fumadocs integration, \`wrapper\` gives the content its prose styles
export default getMDXComponents({ wrapper: DocsBody });`
}
`,
      'components/provider.tsx': `import { navigate } from 'astro:transitions/client';
import type { ReactNode } from 'react';
${providerImports(input)}
export interface ProviderProps {${i18n ? '\n  lang: string;' : ''}
  /** \`Astro.url.pathname\` */
  pathname: string;
  /** \`Astro.params\` */
  params: Record<string, string | undefined>;
  children?: ReactNode;
}

export function Provider({ ${i18n ? 'lang, ' : ''}pathname, params, children }: ProviderProps) {
  return (
    <RootProvider pathname={pathname} params={params} navigate={navigate}${providerProps(input)}>
      {children}
    </RootProvider>
  );
}
${
  i18n
    ? `
/**
 * For the MDX content, which is an island of its own.
 */
export function ContentProvider({ lang, pathname, params, children }: ProviderProps) {
  return (
    <RootProvider
      pathname={pathname}
      params={params}
      navigate={navigate}
      i18n={i18nProvider(translations, lang)}
      theme={{ enabled: false }}
      search={{ enabled: false }}
    >
      {children}
    </RootProvider>
  );
}
`
    : ''
}`,
      'components/docs.tsx': `import { type SerializedPageTree, useFumadocsLoader } from 'fumadocs-core/source/client';
import type { TOCItemType } from 'fumadocs-core/toc';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { Provider, type ProviderProps } from '@/components/provider';
import { baseOptions } from '@/lib/layout.shared';

export interface DocsProps extends ProviderProps {
  tree: SerializedPageTree;
  title: string;
  description?: string;
  toc: TOCItemType[];
}

export function Docs({ tree, title, description, toc, children, ...props }: DocsProps) {
  const data = useFumadocsLoader({ tree });

  return (
    <Provider {...props}>
      <DocsLayout {...baseOptions(${i18n ? 'props.lang' : ''})} tree={data.tree}>
        <DocsPage toc={toc}>
          <DocsTitle>{title}</DocsTitle>
          <DocsDescription>{description}</DocsDescription>
          {children}
        </DocsPage>
      </DocsLayout>
    </Provider>
  );
}
`,
      [`pages/${localeSegment('astro', input.i18n)}docs/[...slug].astro`]: `---
import type { GetStaticPaths, InferGetStaticPropsType } from 'astro';
import Layout from '@/layouts/Layout.astro';
import { Docs } from '@/components/docs';
${input.i18n?.optionalLocale ? i18nImport : ''}import { source } from '@/lib/source';

${astroPagePaths(input.i18n, sourceRef(false))}

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

const { ${i18n ? 'lang, ' : ''}page } = Astro.props;
const { body: Content, toc } = await page.data.load();
const pageTree = await source.serializePageTree(source.getPageTree(${i18n ? 'lang' : ''}));
${i18n ? 'const provider = { lang, pathname: Astro.url.pathname, params: Astro.params };\n' : ''}---

<Layout
  title={page.data.title}
  description={page.data.description}${i18n ? '\n  lang={lang}' : ''}
>
  <Docs
    client:load
    transition:persist="docs"
    ${i18n ? '{...provider}' : 'pathname={Astro.url.pathname}\n    params={Astro.params}'}
    tree={pageTree}
    title={page.data.title}
    description={page.data.description}
    toc={toc}
  >
    <Content${i18n ? ' {...provider}' : ''} />
  </Docs>
</Layout>
`,
      'pages/api/search.ts': `import type { APIRoute } from 'astro';
import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '@/lib/source';

const server = createFromSource(source);

${input.static ? 'export const GET: APIRoute = () => server.staticGET();' : 'export const prerender = false;\nexport const GET: APIRoute = ({ request }) => server.GET(request);'}
`,
    };
  },
};

export const astroContentConfig = `import { defineCollection } from 'astro:content';
import { metaLoader, pageLoader } from '@fumadocs/astro/loaders';

export const collections = {
  docs: defineCollection({ loader: pageLoader() }),
  meta: defineCollection({ loader: metaLoader() }),
};
`;

export const nextProxy = `import { createI18nMiddleware } from 'fumadocs-core/i18n/middleware';
import { i18n } from '@/lib/i18n';

export default createI18nMiddleware(i18n);

export const config = {
  // only the docs routes, add the ones of other features here
  matcher: ['/docs/:path*', '/:lang/docs/:path*'],
};
`;

export const sampleContent = `---
title: Hello World
description: Your first document
---

Welcome to the docs! You can edit this page in \`content/docs/index.mdx\`.

## Heading

<Cards>
  <Card title="Learn more about Fumadocs" href="https://fumadocs.dev" />
</Cards>
`;

export const sampleContentCn = `---
title: 你好，世界
description: 你的第一份文檔
---

歡迎來到文檔！你可以在 \`content/docs/index.cn.mdx\` 編輯這個頁面。
`;

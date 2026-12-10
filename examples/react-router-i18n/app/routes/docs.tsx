import type { Route } from './+types/docs';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { docsClient, source } from '#/lib/source.ts';
import { baseOptions } from '#/lib/layout.shared.tsx';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import { useMDXComponents } from '#/components/mdx.tsx';
import { use } from 'react';

export async function loader({ params }: Route.LoaderArgs) {
  const slugs = params['*'].split('/').filter((v) => v.length > 0);
  const page = source.getPage(slugs, params.lang);
  if (!page) throw new Response('Not found', { status: 404 });

  return {
    path: page.path,
    title: page.data.title,
    description: page.data.description,
    pageTree: await source.serializePageTree(source.getPageTree(params.lang)),
  };
}

function Content({
  path,
  title,
  description,
}: {
  path: string;
  title: string;
  description?: string;
}) {
  const page = docsClient.getPage(path);
  if (!page) throw new Error(`unknown page: ${path}`);

  // content is loaded lazily, call `page.preload()` in your loader to avoid suspending
  const { toc } = use(page.load());
  const Mdx = page.body;

  return (
    <DocsPage toc={toc}>
      <title>{title}</title>
      <meta name="description" content={description} />
      <DocsTitle>{title}</DocsTitle>
      <DocsDescription>{description}</DocsDescription>
      <DocsBody>
        <Mdx components={useMDXComponents()} />
      </DocsBody>
    </DocsPage>
  );
}

export default function Page({ loaderData, params }: Route.ComponentProps) {
  const { pageTree, ...page } = useFumadocsLoader(loaderData);

  return (
    <DocsLayout {...baseOptions(params.lang)} tree={pageTree}>
      <Content {...page} />
    </DocsLayout>
  );
}

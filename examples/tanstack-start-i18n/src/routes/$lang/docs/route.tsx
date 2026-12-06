import { createFileRoute, Outlet } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import { source } from '@/lib/source';
import { baseOptions } from '@/lib/layout.shared';

export const Route = createFileRoute('/$lang/docs')({
  component: Layout,
  loader: ({ params }) => loader({ data: params.lang }),
  // the page tree is the same for every page of a locale, load it once
  staleTime: Infinity,
});

const loader = createServerFn({
  method: 'GET',
})
  .validator((lang?: string) => lang)
  .handler(async ({ data: lang }) => ({
    pageTree: await source.serializePageTree(source.getPageTree(lang)),
  }));

function Layout() {
  const { lang } = Route.useParams();
  const { pageTree } = useFumadocsLoader(Route.useLoaderData());

  return (
    <DocsLayout {...baseOptions(lang)} tree={pageTree}>
      <Outlet />
    </DocsLayout>
  );
}

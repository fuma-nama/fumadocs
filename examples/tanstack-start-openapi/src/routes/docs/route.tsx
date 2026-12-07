import { createFileRoute, Outlet } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { DocsLayout } from 'fumadocs-ui/layouts/notebook';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import { source } from '@/lib/source';
import { baseOptions } from '@/lib/layout.shared';

export const Route = createFileRoute('/docs')({
  component: Layout,
  loader: () => serverLoader(),
  // the page tree is the same for every page, load it once
  staleTime: Infinity,
});

const serverLoader = createServerFn({
  method: 'GET',
}).handler(async () => ({
  pageTree: await source.serializePageTree(source.getPageTree()),
}));

function Layout() {
  const { pageTree } = useFumadocsLoader(Route.useLoaderData());
  const base = baseOptions();

  return (
    <DocsLayout {...base} nav={{ ...base.nav, mode: 'top' }} tree={pageTree}>
      <Outlet />
    </DocsLayout>
  );
}

import { createFileRoute, Outlet } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import { getSource } from '@/lib/source';
import { baseOptions } from '@/lib/layout.shared';

export const Route = createFileRoute('/docs')({
  component: Layout,
  loader: () => serverLoader(),
  // the page tree is the same for every page, load it once
  staleTime: Infinity,
});

const serverLoader = createServerFn({
  method: 'GET',
}).handler(async () => {
  const source = await getSource();
  return { pageTree: await source.serializePageTree(source.getPageTree()) };
});

function Layout() {
  const { pageTree } = useFumadocsLoader(Route.useLoaderData());

  return (
    <DocsLayout {...baseOptions()} tree={pageTree}>
      <Outlet />
    </DocsLayout>
  );
}

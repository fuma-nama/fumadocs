import { source } from '@/lib/source';
import type { Graph } from '@/components/graph-view';
import { i18n } from '@/lib/i18n';

export async function buildGraph(): Promise<Graph> {
  const graph: Graph = { links: [], nodes: [] };

  await Promise.all(
    source.getPages(i18n.defaultLanguage).map(async (page) => {
      if (page.type !== 'docs') return;

      graph.nodes.push({
        id: page.url,
        url: page.url,
        text: page.data.title ?? page.url,
        description: page.data.description,
      });

      const { extractedReferences = [] } = await page.data.load();
      for (const ref of extractedReferences) {
        const refPage = source.getPageByHref(ref.href);
        if (!refPage) continue;

        graph.links.push({
          source: page.url,
          target: refPage.page.url,
        });
      }
    }),
  );

  return graph;
}

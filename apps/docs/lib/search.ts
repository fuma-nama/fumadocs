import { type Page, source } from '@/lib/source';
import { flexsearchFromSource } from 'fumadocs-core/search/flexsearch';
import { findPath } from 'fumadocs-core/page-tree';
import { getSection } from '@/lib/source/navigation';
import { frameworks, isFramework } from '@/lib/framework';

/**
 * The folders and separators above a page, like the default breadcrumbs without the root: only docs are indexed, so
 * every page would start with it.
 */
function getBreadcrumbs(page: Page): string[] {
  const path = findPath(
    source.getPageTree(page.locale).children,
    (node) => node.type === 'page' && node.url === page.url,
  );
  const breadcrumbs: string[] = [];
  for (const node of path ?? []) {
    if (node.type !== 'page' && typeof node.name === 'string' && node.name)
      breadcrumbs.push(node.name);
  }
  return breadcrumbs;
}

/**
 * Pages are tagged with their frameworks, by themselves (`next`) and with their section (`ui/next`): the search dialog
 * filters by one tag, and a page outside `[framework]` has every framework.
 */
export const search = flexsearchFromSource(source, {
  localeMap: { 'zh-TW': 'cjk', ja: 'cjk' },
  async buildIndex(page) {
    const section = getSection(page.slugs[0]);
    const framework = page.params?.framework;
    const tags: string[] = [];
    for (const { value } of frameworks) {
      if (isFramework(framework) && framework !== value) continue;
      tags.push(value, `${section}/${value}`);
    }

    return {
      id: page.url,
      url: page.url,
      title: page.data.title ?? '',
      description: page.data.description,
      structuredData:
        typeof page.data.structuredData === 'function'
          ? await page.data.structuredData()
          : page.data.structuredData,
      tag: tags,
      breadcrumbs: getBreadcrumbs(page),
    };
  },
});

import type { SharedIndex } from './build-index';

export interface SharedDocument {
  id: string;
  content: string;
  page_id: string;
  type: 'page' | 'heading' | 'text';
  breadcrumbs?: string[];
  tags: string[];
  url: string;
  locale?: string;
  table?: string;
}

/**
 * The id of a page's n-th record after its own. Page URLs never contain a raw `#`, so it can't be another page's id.
 */
export function recordId(pageId: string, n: number): string {
  return `${pageId}#${n}`;
}

export function buildDocuments(indexes: SharedIndex[]) {
  const docs: SharedDocument[] = [];

  for (const page of indexes) {
    const pageTag = page.tag ?? [];
    const tags = Array.isArray(pageTag) ? pageTag : [pageTag];
    const data = page.structuredData;
    // Pages of different locales can share a URL, e.g. with `hideLocale: 'always'`
    const pageId = page.locale ? `${page.locale}:${page.id}` : page.id;
    let id = 0;

    docs.push({
      id: pageId,
      page_id: pageId,
      type: 'page',
      content: page.title,
      breadcrumbs: page.breadcrumbs,
      tags,
      url: page.url,
      locale: page.locale,
    });

    const nextId = () => recordId(pageId, id++);

    if (page.description && !data.contents.some((item) => item.content === page.description)) {
      docs.push({
        id: nextId(),
        page_id: pageId,
        tags,
        type: 'text',
        url: page.url,
        content: page.description,
        locale: page.locale,
      });
    }

    for (const heading of data.headings) {
      docs.push({
        id: nextId(),
        page_id: pageId,
        type: 'heading',
        tags,
        url: `${page.url}#${heading.id}`,
        content: heading.content,
        locale: page.locale,
      });
    }

    for (const content of data.contents) {
      docs.push({
        id: nextId(),
        page_id: pageId,
        tags,
        type: 'text',
        url: content.heading ? `${page.url}#${content.heading}` : page.url,
        content: content.content,
        locale: page.locale,
        table: content.table,
      });
    }
  }

  return docs;
}

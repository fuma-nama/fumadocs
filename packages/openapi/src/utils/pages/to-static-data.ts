import type { Document, OperationObject, PathItemObject } from '@/types';
import Slugger from 'github-slugger';
import type { TOCItemType } from 'fumadocs-core/toc';
import type { StructuredData } from 'fumadocs-core/mdx-plugins';
import type { GeneratedPageProps } from './builder';
import { dereference } from '@fumadocs/json-schema';
import { dereferenceBundledDocument } from '@/utils/document/dereference';
import { getOperationTitle } from '@/utils/schema';

/** the `_openapi` data of pages */
export interface InternalOpenAPIMeta {
  method?: string;
  webhook?: boolean;
  deprecated?: boolean;
  preload?: string[];
}

export function toStaticData(
  page: GeneratedPageProps,
  doc: Document,
): {
  toc: TOCItemType[];
  structuredData: StructuredData;
} {
  const proxied = dereferenceBundledDocument(doc).dereferenced;
  const slugger = new Slugger();
  const toc: TOCItemType[] = [];
  const structuredData: StructuredData = { headings: [], contents: [] };

  function addOperation(item: OperationObject, pathItem: PathItemObject, path: string) {
    if (page.showTitle) {
      const title = getOperationTitle(item, pathItem, path);
      const id = slugger.slug(title);

      toc.push({
        depth: 2,
        title,
        url: `#${id}`,
      });
      structuredData.headings.push({
        content: title,
        id,
      });
    }

    if (item.description)
      structuredData.contents.push({
        content: item.description,
        heading: structuredData.headings.at(-1)?.id,
      });
  }

  for (const item of page.operations ?? []) {
    const pathItem = dereference(proxied.paths?.[item.path]);
    const operation = pathItem?.[item.method];
    if (!pathItem || !operation) continue;

    addOperation(operation, pathItem, item.path);
  }

  for (const item of page.webhooks ?? []) {
    const pathItem = dereference(proxied.webhooks?.[item.name]);
    const operation = pathItem?.[item.method];
    if (!pathItem || !operation) continue;

    addOperation(operation, pathItem, `/${item.name}`);
  }

  return { toc, structuredData };
}

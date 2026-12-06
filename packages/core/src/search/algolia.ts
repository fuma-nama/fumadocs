import type { Algoliasearch } from 'algoliasearch';
import type { StructuredData } from '@/mdx-plugins/remark-structure';
import type { LoaderConfig, LoaderOutput } from '@/source/loader';
import type { Awaitable } from '@/types';
import { buildDocuments, createBreadcrumbs } from './server/build-index';
import { recordId } from './server/build-doc';

export interface DocumentRecord {
  /**
   * The ID of document, must be unique
   */
  _id: string;

  title: string;
  description?: string;
  breadcrumbs?: string[];

  /**
   * URL to the page
   */
  url: string;
  structured: StructuredData;

  /**
   * Tag to filter results
   */
  tag?: string;

  /**
   * Locale to filter results
   */
  locale?: string;

  /**
   * Data to be added to each section index
   */
  extra_data?: object;
}

/**
 * Build the search indexes of every page in a source.
 */
export async function toDocuments<C extends LoaderConfig>(
  source: LoaderOutput<C> | (() => Awaitable<LoaderOutput<C>>),
  options: {
    /** Tag to filter results by. */
    tag?: (page: C['page']) => string;
  } = {},
): Promise<DocumentRecord[]> {
  const loader = typeof source === 'function' ? await source() : source;
  const getBreadcrumbs = createBreadcrumbs(loader);

  return buildDocuments(loader, (index, page) => ({
    _id: index.id,
    title: index.title,
    description: index.description,
    breadcrumbs: getBreadcrumbs(page),
    url: index.url,
    structured: index.structuredData,
    tag: options.tag?.(page),
    locale: page.locale,
  }));
}

export interface SyncOptions {
  /**
   * Index Name for documents.
   */
  indexName?: string;

  /**
   * Search indexes
   */
  documents: DocumentRecord[];
}

/**
 * Update index settings and replace all objects
 *
 * @param client - Algolia Admin Client
 * @param options - Index Options
 */
export async function sync(client: Algoliasearch, options: SyncOptions): Promise<void> {
  const { indexName = 'document', documents } = options;
  await setIndexSettings(client, indexName);
  await updateDocuments(client, indexName, documents);
}

export async function setIndexSettings(client: Algoliasearch, indexName: string): Promise<void> {
  await client.setSettings({
    indexName,
    indexSettings: {
      attributeForDistinct: 'page_id',
      attributesToRetrieve: [
        'title',
        'section',
        'content',
        'url',
        'section_id',
        'breadcrumbs',
        'table',
      ],
      searchableAttributes: ['title', 'section', 'content'],
      attributesToSnippet: [],
      attributesForFaceting: ['tag', 'locale'],
    },
  });
}

function toIndex(page: DocumentRecord): BaseIndex[] {
  let id = 0;
  const indexes: BaseIndex[] = [];
  const scannedHeadings = new Set<string>();

  function createIndex(
    section: string | undefined,
    sectionId: string | undefined,
    content: string,
    table?: string,
  ): BaseIndex {
    return {
      objectID: recordId(page._id, id++),
      breadcrumbs: page.breadcrumbs,
      title: page.title,
      url: page.url,
      page_id: page._id,
      tag: page.tag,
      locale: page.locale,
      section,
      section_id: sectionId,
      content,
      table,
      ...page.extra_data,
    };
  }

  if (page.description) indexes.push(createIndex(undefined, undefined, page.description));
  const { headings, contents } = page.structured;

  for (const p of contents) {
    const heading = p.heading ? headings.find((h) => p.heading === h.id) : null;

    const index = createIndex(heading?.content, p.heading, p.content, p.table);

    if (heading && !scannedHeadings.has(heading.id)) {
      scannedHeadings.add(heading.id);

      indexes.push(createIndex(heading.content, heading.id, heading.content));
    }

    indexes.push(index);
  }

  return indexes;
}

export async function updateDocuments(
  client: Algoliasearch,
  indexName: string,
  documents: DocumentRecord[],
): Promise<void> {
  const objects = documents.flatMap(toIndex);

  await client.replaceAllObjects({
    indexName,
    objects: objects as unknown as Record<string, unknown>[],
  });
}

export interface BaseIndex {
  objectID: string;
  title: string;
  url: string;
  tag?: string;
  locale?: string;

  /**
   * The id of page, used for distinct
   */
  page_id: string;

  /**
   * Heading content
   */
  section?: string;

  /**
   * Heading (anchor) id
   */
  section_id?: string;

  breadcrumbs?: string[];

  content: string;
  table?: string;
}

import { useCallback, useRef } from 'react';
import { create, load, type AnyZBSearch, type SearchParams, type ZBSearch } from 'zbsearch';
import { searchSimple } from '@/search/zbsearch/search/simple';
import { searchAdvanced } from '@/search/zbsearch/search/advanced';
import type { advancedSchema, simpleSchema } from '@/search/zbsearch/create-db';
import type { ExportedData } from '@/search/server';
import type { SortedResult } from '@/search';
import { type UseSearchOptions, useSearch } from '../use-search';
import { BASE_PATH, join } from '@/utils/url';

export interface StaticOptions {
  /**
   * Where to download exported search indexes (URL)
   *
   * @defaultValue '/api/search'
   */
  from?: string;

  /**
   * Customize how the search database is initialized (advanced).
   */
  initDB?: () => AnyZBSearch | Promise<AnyZBSearch>;

  /**
   * Filter results with specific tag(s).
   */
  tag?: string | string[];

  /**
   * Filter by locale (for i18n)
   */
  locale?: string;

  /**
   * extra options for search
   */
  search?: Partial<SearchParams<AnyZBSearch>>;
}

const cache = new Map<string, Promise<Database>>();

interface Database {
  type: 'simple' | 'advanced';
  db: AnyZBSearch;
  /**
   * results can be filtered by their `locale` property.
   */
  i18n: boolean;
}

async function loadDB(
  from: string,
  initDB: NonNullable<StaticOptions['initDB']> = () => create({ schema: { _: 'string' } }),
): Promise<Database> {
  const res = await fetch(from);

  if (!res.ok)
    throw new Error(
      `failed to fetch exported search indexes from ${from}, make sure the search database is exported and available for client.`,
    );

  const data = (await res.json()) as ExportedData;
  const db = await initDB();
  load(db, data);
  return { type: data.type, db, i18n: data.i18n === true };
}

function getDBCached({
  from = join(BASE_PATH, '/api/search'),
  initDB,
}: StaticOptions): Promise<Database> {
  const cacheKey = from;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const result = loadDB(from, initDB);
  cache.set(cacheKey, result);
  return result;
}

async function searchStatic(options: StaticOptions, query: string): Promise<SortedResult[]> {
  const { tag, locale, search } = options;
  const { type, db, i18n } = await getDBCached(options);
  const filterLocale = i18n ? locale : undefined;

  if (type === 'simple')
    return searchSimple(db as ZBSearch<typeof simpleSchema>, query, search as never, filterLocale);

  return searchAdvanced(
    db as ZBSearch<typeof advancedSchema>,
    query,
    tag,
    search as never,
    filterLocale,
  );
}

/**
 * Search the indexes exported by the search server, in the browser.
 */
export function useStaticSearch({
  from,
  locale,
  tag,
  ...rest
}: StaticOptions & UseSearchOptions = {}) {
  const latest = useRef(rest);
  latest.current = rest;
  // the key of the tags, an empty tag filters nothing
  const tags = tag?.length ? JSON.stringify(tag) : undefined;
  const run = useCallback(
    (query: string) =>
      searchStatic({ ...latest.current, from, locale, tag: tags && JSON.parse(tags) }, query),
    [from, locale, tags],
  );
  return useSearch(run, rest);
}

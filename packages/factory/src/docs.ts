import { create, freeze, insertMultipleAsync, search } from 'zbsearch';
import type { KnowledgeSource } from './knowledge';
import {
  dataOf,
  loadSources,
  type Source,
  type SourceInput,
  type SourcePage,
  textOfPage,
} from './source';

const schema = {
  url: 'string',
  title: 'string',
  content: 'string',
  locale: 'enum',
} as const;

/** characters that a search shows of a page, the model reads the page for more */
const maxExcerpt = 500;

interface Index {
  pages: SourcePage[];
  db: ReturnType<typeof createDB>;
}

const createDB = () => create({ schema, language: 'multilingual' });

/** the sections of all pages, so a search finds the part of a long page that has the answer */
async function createIndex(sources: Source[]): Promise<Index> {
  const pages: SourcePage[] = [];
  for (const source of sources) for (const page of await source.getPages()) pages.push(page);

  const sections: { url: string; title: string; content: string; locale?: string }[] = [];
  const add = async (page: SourcePage) => {
    const { url, locale } = page;
    const data = dataOf(page);
    const title = page.title ?? data.title ?? url;
    const description = page.description ?? data.description ?? '';
    const text = `${description}\n\n${(await textOfPage(page)) ?? ''}`;
    for (const content of text.split(/^(?=#{1,6} )/m))
      if (content.trim()) sections.push({ url, title, content, locale });
  };
  await Promise.all(pages.map(add));

  const db = createDB();
  await insertMultipleAsync(db, sections);
  freeze(db);
  return { pages, db };
}

/** the docs as a knowledge source, for a reader of a language. The index is built with the first search. */
export function docsOf(input: SourceInput | SourceInput[]): (locale?: string) => KnowledgeSource {
  let current: { sources: Source[]; index: Promise<Index> } | undefined;

  async function getIndex(): Promise<Index> {
    const sources = await loadSources(input);
    // a dynamic source returns another object when its pages change
    if (current && sources.every((source, i) => source === current!.sources[i]))
      return current.index;
    const next = { sources, index: createIndex(sources) };
    current = next;
    return next.index.catch((error) => {
      if (current === next) current = undefined;
      // the model only says that it can't answer
      console.error(error);
      throw error;
    });
  }

  return (locale) => ({
    description:
      'The pages of these docs. A search shows a part of each page, read a page with its URL.',
    async search({ query }) {
      const { db } = await getIndex();
      const { hits } = await search(db, {
        term: query,
        tolerance: 1,
        boost: { title: 2 },
        distinctOn: 'url',
        where: locale ? { locale: { eq: locale } } : undefined,
      });
      const results: { url: string; title: string; content: string }[] = [];
      for (const { document } of hits) {
        const { url, title, content } = document;
        results.push({ url, title, content: content.trim().slice(0, maxExcerpt) });
      }
      return results;
    },
    async read(target) {
      const { pages } = await getIndex();
      const url = target.replace(/^https?:\/\/[^/]+|[?#].*$/g, '') || '/';
      let found: SourcePage | undefined;
      for (const page of pages) {
        if (page.url !== url) continue;
        found ??= page;
        // languages can share their URLs
        if (page.locale === locale) return textOfPage(page);
      }
      if (!found) throw new Error(`there is no page at ${url}`);
      return textOfPage(found);
    },
  });
}

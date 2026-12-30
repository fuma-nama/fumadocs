import type { PageData } from 'fumadocs-core/source';
import { create, freeze, insertMultipleAsync, search } from 'zbsearch';
import type { KnowledgeSource } from './knowledge';
import { loadSources, type Source, type SourceInput, type SourcePage } from './source';

/** characters that a search shows of a page, the model reads the page for more */
const maxExcerpt = 500;

/** the `data` of a page in Fumadocs */
interface FumadocsData extends PageData {
  /** of Fumadocs MDX */
  getText?: (type: 'processed') => Promise<string>;
  /** the Markdown of sources that load at runtime */
  content?: unknown;
}

/** the docs as a knowledge source for readers of a language, its index is built with the first search */
export function docsOf(input: SourceInput | SourceInput[]): (locale?: string) => KnowledgeSource {
  let sources: Source[] = [];
  let index: ReturnType<typeof createIndex> | undefined;

  async function getIndex() {
    const loaded = await loadSources(input);
    // a dynamic source returns another object when its pages change
    if (!index || loaded.some((source, i) => source !== sources[i])) {
      const next = createIndex(loaded);
      sources = loaded;
      index = next;
      next.catch(() => {
        if (index === next) index = undefined;
      });
    }
    return index;
  }

  return (locale) => ({
    description:
      'The pages of these docs. A search shows a part of each page, read a page with its URL.',
    search: async ({ query }) => (await getIndex()).search(query, locale),
    read: async (url) => (await getIndex()).read(url, locale),
  });
}

async function createIndex(sources: Source[]) {
  const pages = new Map<string, SourcePage[]>();
  const sections: { url: string; title: string; content: string; locale: string }[] = [];

  const add = async (page: SourcePage) => {
    const data: PageData = page.data ?? {};
    const { url, locale = '', title = data.title ?? url } = page;
    const { description = data.description ?? '' } = page;
    const text = await textOf(page).catch((error) => {
      // the others still have answers, and `read()` tries this one again
      console.error(`can't read ${url}:`, error);
      return '';
    });
    // by section, so a search shows the part of a long page that has the answer
    for (const content of `${description}\n\n${text}`.trim().split(/^(?=#{1,6} )/m))
      sections.push({ url, title, content: content.trim(), locale });
  };
  const added: Promise<void>[] = [];
  for (const source of sources)
    for (const page of await source.getPages()) {
      const key = keyOf(page.url);
      // languages can share their URLs
      const translations = pages.get(key);
      if (translations) translations.push(page);
      else pages.set(key, [page]);
      added.push(add(page));
    }
  await Promise.all(added);

  const db = create({
    schema: { url: 'string', title: 'string', content: 'string', locale: 'enum' },
    language: 'multilingual',
  });
  await insertMultipleAsync(db, sections);
  freeze(db);

  return {
    async search(query: string, locale?: string) {
      const { hits } = await search(db, {
        term: query,
        tolerance: 1,
        boost: { title: 2 },
        distinctOn: 'url',
        // a site with one language can have its name in the UI, and none in the pages
        where: locale ? { locale: { in: [locale, ''] } } : undefined,
      });
      const found: Pick<(typeof sections)[number], 'url' | 'title' | 'content'>[] = [];
      for (const { document } of hits) {
        const { url, title, content } = document;
        found.push({ url, title, content: content.slice(0, maxExcerpt) });
      }
      return found;
    },
    async read(url: string, locale?: string) {
      const translations = pages.get(keyOf(url)) ?? pages.get(keyOf(new URL(url, site).pathname));
      if (!translations) return `There is no page at ${url}`;
      return textOf(translations.find((page) => page.locale === locale) ?? translations[0]);
    },
  };
}

/** stands for the address of the site, which pages leave out of their URLs */
const site = 'http://docs';

/** the same for all ways to write the URL of a page, like with a hash or encoded */
function keyOf(url: string): string {
  const { origin, pathname } = new URL(url, site);
  return origin + pathname.replace(/\/$/, '');
}

/** the Markdown of a page, or its plain text without any */
async function textOf(page: SourcePage): Promise<string> {
  if (page.getText) return (await page.getText()) ?? '';
  const data: FumadocsData = page.data ?? {};
  if (data.getText) return data.getText('processed');
  if (typeof data.content === 'string') return data.content;

  // of generated pages, like those of an OpenAPI schema
  const { headings = [], contents = [] } =
    (typeof data.structuredData === 'function'
      ? await data.structuredData()
      : data.structuredData) ?? {};
  const titles = new Map<string | undefined, string>();
  for (const { id, content } of headings) titles.set(id, content);
  let text = '';
  let current: string | undefined;
  for (const { heading, content } of contents) {
    if (heading !== current) text += `## ${titles.get(heading) ?? heading}\n\n`;
    current = heading;
    text += `${content}\n\n`;
  }
  return text;
}

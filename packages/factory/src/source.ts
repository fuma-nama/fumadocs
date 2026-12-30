import type { Awaitable } from './config';

/** The pages of a site, as its framework reads them. The output of Fumadocs `loader()` is one. */
export interface Source {
  getPages: () => Awaitable<Iterable<SourcePage>>;
}

/** a source, or a function that returns it, like `getSource()` */
export type SourceInput = Source | (() => Awaitable<Source>);

export interface SourcePage {
  url: string;
  /** Its title, description and content in Markdown, for the chat. Pages of Fumadocs have them in `data`. */
  title?: string;
  description?: string;
  getText?: () => Awaitable<string | undefined>;
  /** the language of a site that has several */
  locale?: string;
  /** its file, to name it when it fails */
  absolutePath?: string;
  /** loads the content, and throws for a mistake in it */
  load?: () => unknown;
  /** of Fumadocs, `structuredData()` loads the content too */
  data?: object;
}

export const loadSources = (input: SourceInput | SourceInput[]): Promise<Source[]> =>
  Promise.all([input].flat().map(async (item) => (typeof item === 'function' ? item() : item)));

/** loads all pages, and returns what fails */
export async function checkPages(input: SourceInput | SourceInput[]): Promise<string> {
  // the pages of a dynamic file often fail alike
  const problems = new Set<string>();
  const checks: Promise<void>[] = [];
  const check = async (page: SourcePage) => {
    const { absolutePath, url, data } = page;
    try {
      if (page.load) await page.load();
      // what search indexes too, a mistake in the syntax of a page only fails here
      else if (data && 'structuredData' in data && typeof data.structuredData === 'function')
        await data.structuredData();
    } catch (error) {
      problems.add(`${absolutePath ?? url}: ${(error as Error).message}\n\n`);
    }
  };
  for (const source of await loadSources(input))
    for (const page of await source.getPages()) checks.push(check(page));
  await Promise.all(checks);
  return Array.from(problems).join('');
}

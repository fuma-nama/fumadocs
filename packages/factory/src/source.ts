import type { Awaitable } from './config';

/** The pages of a site, as its framework reads them. The output of Fumadocs `loader()` is one. */
export interface Source {
  getPages: () => Awaitable<Iterable<SourcePage>>;
}

/** a source, or a function that returns it, like `getSource()` */
export type SourceInput = Source | (() => Awaitable<Source>);

export interface SourcePage {
  url: string;
  /** for the search of a chat, like `description` and `getText()`. Fumadocs has them in `data`. */
  title?: string;
  description?: string;
  /** the language of a site that has several */
  locale?: string;
  /** its content in Markdown */
  getText?: () => Awaitable<string | undefined>;
  /** its file, to name it when it fails */
  absolutePath?: string;
  /** loads the content, and throws for a mistake in it */
  load?: () => unknown;
  /** of Fumadocs, `structuredData()` loads the content too */
  data?: object;
}

export async function loadSources(source: SourceInput | SourceInput[]): Promise<Source[]> {
  const loaded: Awaitable<Source>[] = [];
  for (const item of [source].flat()) loaded.push(typeof item === 'function' ? item() : item);
  return Promise.all(loaded);
}

/** what the content sources of Fumadocs have in `data` */
interface PageData {
  title?: string;
  description?: string;
  /** of Fumadocs MDX */
  getText?: (type: 'processed') => Promise<string>;
  /** of sources that load at runtime */
  content?: unknown;
  /** of all, also of generated pages like the ones of an OpenAPI schema */
  structuredData?: StructuredData | (() => Awaitable<StructuredData>);
}

interface StructuredData {
  headings: { id: string; content: string }[];
  contents: { heading?: string; content: string }[];
}

/** a site can have other types for them in its own schema */
export const dataOf = ({ data = {} }: SourcePage): PageData => data;

/** the Markdown of a page, or its plain text without any */
export async function textOfPage(page: SourcePage): Promise<string | undefined> {
  if (page.getText) return page.getText();
  const data = dataOf(page);
  if (data.getText) return data.getText('processed');
  if (typeof data.content === 'string') return data.content;
  const structured =
    typeof data.structuredData === 'function' ? await data.structuredData() : data.structuredData;
  if (!structured) return;
  const headings = new Map<string | undefined, string>();
  for (const { id, content } of structured.headings) headings.set(id, content);
  let text = '';
  let last: string | undefined;
  for (const { heading, content } of structured.contents) {
    if (heading !== last) text += `## ${headings.get(heading) ?? heading}\n\n`;
    last = heading;
    text += `${content}\n\n`;
  }
  return text;
}

/** loads all pages, and returns what fails */
export async function checkPages(source: SourceInput | SourceInput[]): Promise<string> {
  // the pages of a dynamic file often fail alike
  const problems = new Set<string>();
  const checks: Promise<void>[] = [];
  const check = async (page: SourcePage) => {
    const { absolutePath, url } = page;
    const data = dataOf(page);
    try {
      if (page.load) await page.load();
      // what search indexes too, a mistake in the syntax of a page only fails here
      else if (typeof data.structuredData === 'function') await data.structuredData();
    } catch (error) {
      problems.add(`${absolutePath ?? url}: ${(error as Error).message}\n\n`);
    }
  };
  for (const loaded of await loadSources(source))
    for (const page of await loaded.getPages()) checks.push(check(page));
  await Promise.all(checks);
  return Array.from(problems).join('');
}

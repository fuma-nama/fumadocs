import { existsSync, realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { flattenTree } from 'fumadocs-core/page-tree';
import type { LoaderOutput, Page } from 'fumadocs-core/source';
import { validateFiles } from 'next-validate-link';
import type { FactoryConfig } from './config';

/** what the loaders of the site say about its docs */
export interface Docs {
  /** the paths and globs of the content, relative to the root of the repository */
  files: string[];
  /** the paths and globs of its translations */
  translations: string[];
  /** the files of the pages with their titles, in the order of the sidebar */
  index: string;
  /** the messages about broken syntax and links, and pages that the sidebar misses. The key of one stays the same when lines move. */
  problems: () => Promise<Map<string, string>>;
}

export async function openDocs(
  root: string,
  { source }: Pick<FactoryConfig, 'source'>,
): Promise<Docs> {
  const sites: LoaderOutput[] = [];
  for (const site of [source].flat()) sites.push(typeof site === 'function' ? await site() : site);

  /** generated pages have none */
  function fileOf(page: Page | undefined): string | undefined {
    if (!page?.absolutePath) return;
    // Git finds what is behind a link only there
    const file = path.relative(root, realpathSync(page.absolutePath)).split(path.sep).join('/');
    return /^(?:\.\.|\/|\w:)/.test(file) ? undefined : file;
  }

  const folders = new Map<string, LoaderOutput>();
  const titles = new Map<string, string>();
  for (const site of sites) {
    for (const page of site.getPages()) {
      const file = fileOf(page)?.split('/');
      if (!file) continue;
      const name = page.path.split('/');
      while (name.length > 0 && file.at(-1) === name.at(-1)) {
        file.pop();
        name.pop();
      }
      folders.set(file.join('/'), site);
    }
    const language = site._i18n?.defaultLanguage;
    for (const { url } of flattenTree(site.getPageTree(language).children)) {
      const page = site.getPageByUrl(url, language);
      const file = fileOf(page);
      // a file with path params has many pages
      if (page && file) titles.set(file, page.data.title);
    }
  }
  let index = '';
  for (const [file, title] of titles) index += `- ${file}: ${title}\n`;

  const files: string[] = [];
  const translations = new Set<string>();
  for (const [folder, { _i18n: i18n }] of folders) {
    // content at the root of the repository is between other files
    if (folder) files.push(folder);
    else files.push('**/*.{md,mdx}', '**/meta{,.*}.json');
    if (!i18n || i18n.parser === 'none') continue;
    for (const language of i18n.languages)
      if (language !== i18n.defaultLanguage)
        translations.add(
          i18n.parser === 'dir' ? path.posix.join(folder, language) : `**/*.${language}.*`,
        );
  }

  return {
    files,
    translations: [...translations],
    index,

    async problems() {
      const found = new Map<string, string>();
      const urls = new Map<string, object>();
      const byFile = new Map<string, string>();
      const bases = new Set<string>();

      for (const site of sites) {
        const language = site._i18n?.defaultLanguage;
        const listed = new Set<string>();
        for (const item of flattenTree(site.getPageTree(language).children)) listed.add(item.url);

        for (const page of site.getPages(language)) {
          const segments = page.url.split('/');
          let base = segments.length - page.slugs.length;
          // links may leave out the locale, and the params that a site fills in
          for (const hidden of [undefined, language, ...Object.values(page.params ?? {}).flat()]) {
            const i = hidden ? segments.indexOf(hidden) : -1;
            if (i !== -1) segments.splice(i, 1);
            if (i !== -1 && i < base) base--;
            const url = segments.join('/') || '/';
            for (const form of [url, decodeURI(url)]) urls.set(form, {}).set(`${form}/`, {});
            bases.add(`${segments.slice(0, base).join('/')}/`);
          }

          const file = fileOf(page);
          if (!file) continue;
          if (!byFile.has(file)) byFile.set(file, page.url);
          if (!listed.has(page.url))
            found.set(
              `${file}: the page is not in the sidebar, add it to the \`pages\` of the \`meta.json\``,
              `sidebar ${file}`,
            );
        }
      }

      for (const [file, url] of byFile) {
        const content = await fs.readFile(path.join(root, file), 'utf8');
        const results = await validateFiles([{ path: file, content, url }], {
          scanned: { urls, fallbackUrls: [] },
          checkRelativePaths: 'as-url',
          pathToUrl: (target) => byFile.get(target) ?? `/${target}`,
          ignoreFragment: true,
          ignoreQuery: true,
          // other routes of the app aren't known
          whitelist: (link) => {
            if (link[0] !== '/') return false;
            const pathname = link.replace(/[?#].*/, '');
            return (
              ![...bases].some((base) => `${pathname}/`.startsWith(base)) ||
              existsSync(new URL(`public${pathname}`, pathToFileURL('./')))
            );
          },
          markdown: {
            components: {
              Card: { attributes: ['href'] },
              Link: { attributes: ['href'] },
              a: { attributes: ['href'] },
            },
          },
        }).catch((error: Error) => {
          found.set(`${file}: ${error.message}`, file);
        });
        for (const { url: link } of results?.[0]?.errors ?? [])
          found.set(
            `${file}: the link \`${link}\` goes to no page`,
            // one that another page has already can be a route next to the docs
            link[0] === '/' ? link : `${file} ${link}`,
          );
      }
      return found;
    },
  };
}

import { EPub, type Chapter, type Options } from 'epub-gen-memory';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LoaderConfig, Page } from 'fumadocs-core/source';
import { getPagesInTreeOrder } from './toc-builder';
import { markdownToHtml } from './markdown-to-html';
import { defaultEpubStyles } from './default-styles';
import type { EpubExportOptions } from './types';

export { defaultEpubStyles } from './default-styles';
export type { EpubConfig, EpubExportOptions } from './types';

export interface EpubExportAPI {
  GET: (request: Request) => Promise<Response>;
}

/**
 * A route handler that exports the docs as an EPUB file.
 *
 * The route is guarded by `secret`: it is rejected entirely when the secret is unset (e.g. a missing
 * environment variable), otherwise the request must carry `Authorization: Bearer <secret>`.
 *
 * @example
 * ```ts
 * import { createEpubExportAPI } from 'fumadocs-epub';
 * import { source } from '@/lib/source';
 *
 * export const { GET } = createEpubExportAPI({
 *   source,
 *   title: 'Documentation',
 *   secret: process.env.EXPORT_SECRET,
 * });
 * ```
 */
export function createEpubExportAPI<C extends LoaderConfig>(
  options: EpubExportOptions<C> & {
    secret: string | undefined;
    /** @defaultValue 'docs.epub' */
    filename?: string;
  },
): EpubExportAPI {
  const { secret, filename = 'docs.epub', ...rest } = options;

  return {
    async GET(request) {
      if (!secret) return new Response('the export secret is not configured.', { status: 503 });
      const auth = request.headers.get('authorization');
      if (auth?.replace(/^Bearer\s+/i, '') !== secret)
        return new Response('Unauthorized', { status: auth ? 403 : 401 });

      const buffer = await exportEpub(rest as EpubExportOptions<C>);

      return new Response(new Uint8Array(buffer), {
        headers: {
          'Content-Type': 'application/epub+zip',
          'Content-Disposition': attachmentHeader(filename),
        },
      });
    },
  };
}

function attachmentHeader(filename: string): string {
  if (!/[^\x20-\x7E]|["\\]/.test(filename)) return 'attachment; filename="' + filename + '"';

  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (character) => '%' + character.charCodeAt(0).toString(16).toUpperCase(),
  );
  return 'attachment; filename="docs.epub"; filename*=UTF-8\'\'' + encoded;
}

/**
 * Get page directory for resolving relative image paths
 */
function getPageDir(page: Page, cwd: string): string {
  if (page.absolutePath) {
    return path.dirname(page.absolutePath);
  }
  return path.resolve(cwd, path.dirname(page.path));
}

/**
 * Resolve cover image path - support file://, http(s)://, /public/..., or relative
 */
function resolveCoverPath(
  cover: string | undefined,
  cwd: string,
  publicDir?: string,
): string | undefined {
  if (!cover) return undefined;
  if (cover.startsWith('file://') || cover.startsWith('http://') || cover.startsWith('https://'))
    return cover;
  if (cover.startsWith('/')) {
    const base = publicDir ?? path.join(cwd, 'public');
    return pathToFileUrl(path.join(base, cover.slice(1)));
  }
  return pathToFileUrl(path.resolve(cwd, cover));
}

function pathToFileUrl(filePath: string): string {
  return pathToFileURL(filePath).href;
}

/**
 * Export Fumadocs documentation to EPUB format.
 *
 * @param options - Export configuration with source and epub config
 * @returns Promise resolving to the EPUB file as a Buffer
 *
 * @example
 * ```ts
 * import { exportEpub } from 'fumadocs-epub';
 * import { source } from '@/lib/source';
 *
 * const buffer = await exportEpub({
 *   source,
 *   title: 'My Documentation',
 *   author: 'My Team',
 *   cover: '/cover.png',
 * });
 * ```
 */
export async function exportEpub<C extends LoaderConfig>(
  options: EpubExportOptions<C>,
): Promise<Buffer> {
  const cwd = process.cwd();
  const {
    source: input,
    getMarkdown = async (page) => {
      try {
        const data = page.data as typeof page.data & {
          getText: (type: string) => Promise<string>;
        };
        return await data.getText('processed');
      } catch {
        console.warn(
          `Failed to get processed markdown for page "${page.absolutePath ?? page.path}", please specify the "getMarkdown" option.`,
        );
      }
    },
    title,
    author = 'anonymous',
    description,
    language = 'en',
    publisher = 'anonymous',
    cover,
    outputPath,
    includePages,
    excludePages,
    css,
    publicDir = path.resolve('public'),
  } = options;

  const source = typeof input === 'function' ? await input() : input;
  const locale =
    options.language && source._i18n?.languages.includes(options.language)
      ? options.language
      : undefined;
  // Get pages in tree order (navigation order)
  const pageTree = source.getPageTree(locale);
  const orderedPages = getPagesInTreeOrder(pageTree, (node) =>
    source.getNodePage?.(node, locale),
  ).filter((p): p is Page => p != null);

  // Fallback to getPages() if tree order yields no pages (e.g. i18n)
  const pages = orderedPages.length > 0 ? orderedPages : source.getPages(locale);

  // Filter pages
  const filteredPages = pages.filter((page) => {
    if (includePages && !includePages(page)) return false;
    if (excludePages && excludePages(page)) return false;
    return true;
  });

  // every chapter is named before converting, so links to later chapters resolve
  const chapters = new Map<Page, { filename: string; markdown: string }>();
  for (const page of filteredPages) {
    const markdown = await getMarkdown(page);
    if (markdown) chapters.set(page, { filename: `chapter-${chapters.size + 1}.xhtml`, markdown });
  }

  const content: Chapter[] = [];
  for (const [page, { filename, markdown }] of chapters) {
    const html = await markdownToHtml(markdown, getPageDir(page, cwd), publicDir, (href) => {
      const url = source.resolveHref(href, page);
      // a relative link to no page, it can't be looked up from the root
      if (url.startsWith('./') || url.startsWith('../')) return;

      const target = source.getPageByHref(url, { language: page.locale });
      const chapter = target && chapters.get(target.page);
      if (chapter) return href.replace(/^[^?#]*/, chapter.filename);
    });
    content.push({ title: page.data.title, filename, content: html });
  }

  const epubOptions: Options = {
    title,
    author: Array.isArray(author) ? author : [author],
    description,
    lang: language,
    publisher,
    cover: resolveCoverPath(cover, cwd, publicDir) ?? cover,
    css: css ?? defaultEpubStyles,
    prependChapterTitles: true,
    numberChaptersInTOC: true,
    tocTitle: 'Table of Contents',
  };

  // the named export, Node.js gives `module.exports` as the default export of CommonJS
  const buffer = await new EPub(epubOptions, content).genEpub();

  if (outputPath) {
    const fs = await import('node:fs/promises');
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, buffer);
  }
  return buffer;
}

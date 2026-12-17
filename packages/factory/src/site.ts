import { existsSync, realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Node } from 'fumadocs-core/page-tree';
import type { LoaderOutput, Page } from 'fumadocs-core/source';
import type { Plugin } from 'vite';
import type { FactoryConfig } from './config';

/** loads a module of the site with the Vite config `factory.vite.ts`, each call runs the current files */
export async function importModule<T>(file: string, plugins: Plugin[] = []): Promise<T> {
  const { createServer, createServerModuleRunner } = await import('vite');
  const files = await fs.readdir('.');
  // not `vite.config.ts`, the plugins of a framework expect its own server
  const configFile = files.find((name) => /^factory\.vite\.m?[jt]s$/.test(name));
  const server = await createServer({
    configFile: configFile ?? false,
    plugins,
    mode: 'production',
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  // it stays open, modules can import others later, like the pages of a source
  const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
  return runner.import<T>(path.resolve(file)).catch((error: Error & { id?: string }) => {
    // a syntax error doesn't always name its file
    if (error.id && !error.message.includes(error.id))
      error.message = `${error.id}: ${error.message}`;
    throw error;
  });
}

/** runs a script that can import the modules of the site */
export async function runScript(code: string): Promise<void> {
  const file = path.resolve('factory.eval.ts');
  await importModule(file, [
    {
      name: 'fumadocs-factory:eval',
      enforce: 'pre',
      resolveId: (id) => (id === file ? id : undefined),
      load: (id) => (id === file ? code : undefined),
    },
  ]);
}

type Site = Pick<FactoryConfig, 'source'>;

async function loadersOf({ source }: Site): Promise<LoaderOutput[]> {
  const loaders: LoaderOutput[] = [];
  for (const item of [source].flat())
    loaders.push(typeof item === 'function' ? await item() : item);
  return loaders;
}

/** relative to the root of the repository, generated pages have none */
function fileOf(root: string, { absolutePath }: Page): string | undefined {
  if (!absolutePath || !existsSync(absolutePath)) return;
  // Git finds what is behind a link only there
  return path.relative(root, realpathSync(absolutePath)).split(path.sep).join('/');
}

export interface ListOptions {
  /** only the pages below a URL */
  url?: string;
  /** only the folders, with how many pages they have */
  folders?: boolean;
}

/** the pages like in the sidebar, and those that it misses, in the format of `llms.txt` with the files of the pages */
export async function listPages(
  root: string,
  site: Site,
  { url = '', folders = false }: ListOptions = {},
): Promise<string> {
  const base = `${url.replace(/\/$/, '')}/`;
  const lines: string[] = [];
  for (const loader of await loadersOf(site)) {
    const language = loader._i18n?.defaultLanguage;
    const listed = new Set<string>();

    /** @returns how many pages it adds */
    function add(page: Page | undefined, indent = ''): number {
      if (!page || !`${page.url}/`.startsWith(base)) return 0;
      const { title, description } = page.data;
      const file = fileOf(root, page);
      // a file of a dynamic path has many pages
      if (listed.has(file ?? page.url)) return 0;
      listed.add(file ?? page.url);
      if (!folders)
        lines.push(
          `${indent}- [${title}](${page.url}): ${description ? `${description} ` : ''}(${file ?? 'generated'})`,
        );
      return 1;
    }

    function addNodes(nodes: Node[], indent = ''): number {
      let count = 0;
      for (const node of nodes) {
        if (node.type === 'page') count += add(loader.getNodePage(node, language), indent);
        if (node.type !== 'folder') continue;
        const name = loader.getNodeMeta(node, language)?.data.title ?? node.name;
        const line = lines.push('') - 1;
        const inside = addNodes(
          node.index ? [node.index, ...node.children] : node.children,
          `${indent}  `,
        );
        if (inside === 0) lines.length = line;
        else
          lines[line] =
            `${indent}- ${typeof name === 'string' ? name : 'Folder'}, pages: ${inside}`;
        count += inside;
      }
      return count;
    }

    addNodes(loader.getPageTree(language).children);
    const line = lines.push('') - 1;
    let others = 0;
    for (const page of loader.getPages(language)) others += add(page);
    if (others === 0) lines.length = line;
    else lines[line] = `\nNot in the sidebar, pages: ${others}\n`;
    lines.push('');
  }
  return lines.join('\n').trim();
}

/** what a page has for its readers, and for scripts */
export async function describePage(root: string, site: Site, url: string): Promise<string> {
  for (const loader of await loadersOf(site)) {
    const page = loader.getPageByUrl(url.replace(/[?#].*$/, ''));
    if (!page) continue;
    let out = `# ${page.data.title}\n\n- url: ${page.url}\n- file: ${fileOf(root, page) ?? 'generated'}\n`;
    const others: string[] = [];
    for (const key in page.data) {
      // a getter can compile the page
      const value: unknown = Object.getOwnPropertyDescriptor(page.data, key)?.value;
      if (['string', 'number', 'boolean'].includes(typeof value)) out += `- ${key}: ${value}\n`;
      else others.push(key);
    }
    out += `- more in \`page.data\`, for \`eval\`: ${others.join(', ')}\n`;
    const { headings = [], contents = [] } = (await contentOf(page)) ?? {};
    const titles = new Map<string | undefined, string>();
    for (const { id, content } of headings) titles.set(id, content);
    let current: string | undefined;
    for (const { heading, content } of contents) {
      if (heading !== current) out += `\n## ${titles.get(heading)} (#${heading})\n`;
      current = heading;
      out += `\n${content}\n`;
    }
    return out;
  }
  throw new Error(`no page has the URL \`${url}\``);
}

/** loads the content of a page, what search indexes too. A mistake in its syntax only fails here. */
async function contentOf({ data: { structuredData } }: Page) {
  return typeof structuredData === 'function' ? structuredData() : structuredData;
}

/** loads all pages in all languages, and returns what fails */
export async function checkPages(root: string, site: Site): Promise<string> {
  const pages = new Map<string, Page>();
  for (const loader of await loadersOf(site))
    for (const page of loader.getPages()) {
      const key = fileOf(root, page) ?? page.url;
      if (!pages.has(key)) pages.set(key, page);
    }
  let problems = '';
  await Promise.all(
    Array.from(pages, async ([key, page]) => {
      try {
        await contentOf(page);
      } catch (error) {
        problems += `${key}: ${(error as Error).message}\n\n`;
      }
    }),
  );
  return problems;
}

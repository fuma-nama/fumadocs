import { realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { flattenTree } from 'fumadocs-core/page-tree';
import { llms, type LoaderOutput, type Page } from 'fumadocs-core/source';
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

/** the page tree of each loader as Markdown, with the files of its pages */
export async function pageTree(
  root: string,
  { source }: Pick<FactoryConfig, 'source'>,
): Promise<string> {
  function fileOf({ absolutePath }: Page): string {
    if (!absolutePath) return 'generated';
    // Git finds what is behind a link only there
    return path.relative(root, realpathSync(absolutePath)).split(path.sep).join('/');
  }

  let out = '';
  for (const item of [source].flat()) {
    const loader: LoaderOutput = typeof item === 'function' ? await item() : item;
    const language = loader._i18n?.defaultLanguage;
    const { index } = llms(loader, {
      renderDescription(node) {
        const page = node.type === 'page' && loader.getNodePage(node, language);
        return page ? fileOf(page) : '';
      },
    });
    out += `${index(language)}\n`;

    const listed = new Set<string>();
    for (const { url } of flattenTree(loader.getPageTree(language).children)) listed.add(url);
    let others = '';
    for (const page of loader.getPages(language))
      if (!listed.has(page.url)) others += `- [${page.data.title}](${page.url}): ${fileOf(page)}\n`;
    if (others) out += `\nNot in the sidebar:\n\n${others}`;
    out += '\n';
  }
  return out;
}

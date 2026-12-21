import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from 'fumadocs-core/source';
import type { Plugin } from 'vite';
import type { FactoryConfig } from './config';

async function loadVite(): Promise<typeof import('vite')> {
  const root = createRequire(path.resolve('package.json'));
  for (const from of [undefined, 'astro/package.json', 'fumapress/package.json']) {
    try {
      const req = from ? createRequire(root.resolve(from)) : root;
      return await import(pathToFileURL(req.resolve('vite')).href);
    } catch {
      // try the next package that may provide vite
    }
  }
  return import('vite');
}

/** loads a module of the site with the Vite config `factory.vite.ts`, each call runs the current files */
export async function importModule<T>(file: string, plugins: Plugin[] = []): Promise<T> {
  const { createServer, createServerModuleRunner } = await loadVite();
  const files = await fs.readdir('.');
  // not `vite.config.ts`, the plugins of a framework expect its own server
  const configFile = files.find((name) => /^factory\.vite\.m?[jt]s$/.test(name));
  const nodeEnv = process.env.NODE_ENV;
  const server = await createServer({
    configFile: configFile ?? false,
    plugins,
    mode: 'production',
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  }).finally(() => {
    // Vite sets `development` when it's unset, which the agent's commands inherit and `next build` fails on
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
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

/** loads all pages in all languages, and returns what fails */
export async function checkPages({ source }: Pick<FactoryConfig, 'source'>): Promise<string> {
  // the pages of a dynamic file often fail alike
  const problems = new Set<string>();
  const checks: Promise<void>[] = [];
  const check = async ({ absolutePath, url, data }: Page) => {
    try {
      // what search indexes too, a mistake in the syntax of a page only fails here
      if (typeof data.structuredData === 'function') await data.structuredData();
    } catch (error) {
      problems.add(`${absolutePath ?? url}: ${(error as Error).message}\n\n`);
    }
  };
  for (const item of [source].flat()) {
    const loader = typeof item === 'function' ? await item() : item;
    for (const page of loader.getPages()) checks.push(check(page));
  }
  await Promise.all(checks);
  return Array.from(problems).join('');
}

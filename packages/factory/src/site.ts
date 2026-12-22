import fs from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';

/** loads a module of the site with the Vite config `factory.vite.ts`, each call runs the current files */
export async function importModule<T>(file: string, plugins: Plugin[] = []): Promise<T> {
  const { createServer, createServerModuleRunner } = await import('vite');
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

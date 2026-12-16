import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import { createRequire, registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Agent, LanguageModel, OutputInterface, ToolLoopAgentSettings, ToolSet } from 'ai';
import type { LoaderOutput } from 'fumadocs-core/source';
import type { RolldownPluginOption } from 'rolldown';
import type { PreparedTask } from './task';

export type Awaitable<T> = T | Promise<T>;

/** the output of `loader()`, or a function that returns it, like `getSource()` */
export type Source = LoaderOutput | (() => Awaitable<LoaderOutput>);

export type AgentSettings = ToolLoopAgentSettings<
  never,
  ToolSet,
  Record<string, unknown>,
  OutputInterface
>;

export interface FactoryConfig {
  source: Source | Source[];
  /** An AI Gateway model id, or a model of an AI SDK provider. */
  model?: LanguageModel;
  /** parts of a config from packages, they come before your own */
  plugins?: FactoryPlugin[];
  /**
   * Globs of more files that the agent can edit, relative to the root of the repository.
   *
   * Without them, it edits the pages, and what is in the folders of a site that isn't at the root of the repository. Translations, manifests of packages, guides for agents and hidden folders always need an entry.
   */
  include?: string[];
  /**
   * Globs of files to leave alone, like tests and generated pages, relative to the root of the repository.
   *
   * Their changes start no run, and the agent can't edit them. An entry can't take files back with `!`.
   */
  ignore?: string[];
  /** Shell commands that have to pass, like a type check. The agent fixes what its edits break, files that only a check writes are no edits. */
  checks?: string[];
  /** More tools for the agent, next to its shell. Called once, when the agent starts. */
  tools?: () => Awaitable<ToolSet>;
  /** Creates the agent from the default settings, to change them or to use another AI SDK agent. */
  agent?: (
    settings: AgentSettings,
  ) => Agent<never, ToolSet, Record<string, unknown>, OutputInterface>;
  /**
   * When to end a run early, on every machine and with every `agent`. Its edits until then are kept.
   *
   * `steps` are the answers of the model, and `spend` is in USD. Only AI Gateway reports the price of a call, with other providers set `steps`.
   *
   * @defaultValue `{ steps: 200, minutes: 60, spend: 5 }`
   */
  limits?: Partial<PreparedTask['limits']>;
  /**
   * Let runs upgrade the Fumadocs packages of the site, weekly and by hand.
   *
   * @defaultValue true
   */
  upgrade?: boolean;
  /**
   * Open pull requests as drafts.
   *
   * @defaultValue true
   */
  draft?: boolean;
}

/**
 * What a package can add to a config.
 *
 * Like the config, it runs in the checkout: in GitHub Actions and on a laptop. It is never next to a token that can write to the repository, what needs one is a `Platform`.
 */
export type FactoryPlugin = Pick<FactoryConfig, 'include' | 'ignore' | 'checks' | 'tools'>;

/** a config with its plugins merged */
export interface LoadedConfig
  extends Omit<FactoryConfig, 'plugins' | keyof FactoryPlugin>, Required<FactoryPlugin> {}

export function defineConfig(config: FactoryConfig): FactoryConfig {
  return config;
}

/** the default export of `factory.config.ts` in the current directory */
export async function loadConfig(): Promise<LoadedConfig> {
  const files = await fs.readdir('.');
  const name = files.find((file) => /^factory\.config\.m?[jt]s$/.test(file));
  if (!name)
    throw new Error(
      `no \`factory.config.ts\` in ${process.cwd()}, create it with \`npx @fumadocs/cli feature factory\`, or merge the branch that has it`,
    );
  const load = files.some((file) => file.startsWith('astro.config.')) ? loadAstro : loadRolldown;
  const { default: config } = await load<{ default?: FactoryConfig }>(path.resolve(name)).catch(
    (cause: Error) => {
      throw new Error(`can't load \`${name}\`: ${cause.message}`, { cause });
    },
  );
  if (!config?.source) throw new Error(`\`${name}\` has no default export with \`source\``);

  const { plugins = [], ...own } = config;
  const parts: FactoryPlugin[] = [...plugins, own];
  const loaded: LoadedConfig = {
    ...own,
    include: [],
    ignore: [],
    checks: [],
    async tools() {
      const tools: ToolSet = {};
      for (const part of parts) Object.assign(tools, await part.tools?.());
      return tools;
    },
  };
  for (const { include = [], ignore = [], checks = [] } of parts) {
    loaded.include.push(...include);
    loaded.ignore.push(...ignore);
    loaded.checks.push(...checks);
  }
  return loaded;
}

/** bundlers know styles, images and packages that Node.js doesn't */
const assets: RolldownPluginOption = {
  name: 'fumadocs-factory:assets',
  load: {
    filter: { id: /\.(?!(?:[cm]?[jt]sx?|json|mdx?|ya?ml)(?:$|\?))\w+(?:\?.*)?$/ },
    handler: () => ({ code: 'export default ""', moduleType: 'js' }),
  },
};

let hooked = false;

function hookImports(): void {
  if (hooked) return;
  hooked = true;
  registerHooks({
    resolve(specifier, context, next) {
      if (/^(?:server|client)-only$|\.(?:css|s[ac]ss|less)$/.test(specifier))
        return { url: 'data:text/javascript,', shortCircuit: true };
      try {
        return next(specifier, context);
      } catch (error) {
        // like `next/cache`, of a package without `exports`
        if (
          (error as { code?: string }).code === 'ERR_MODULE_NOT_FOUND' &&
          /^(?:@[^/]+\/)?[^./@:][^/:]*\/[^:]*\/?[^./:]+$/.test(specifier)
        )
          return next(`${specifier}.js`, context);
        throw error;
      }
    },
  });
}

async function loadRolldown<T>(file: string): Promise<T> {
  hookImports();
  const { unrun } = await import('unrun');
  const run = async <T>(path: string, plugins: RolldownPluginOption[]) =>
    (await unrun<T>({ path, preset: 'bundle-require', inputOptions: { plugins } })).module;

  const plugins = [assets];
  // the content source of the site can be another one
  const mdx = await import('fumadocs-mdx/rolldown').catch((error: { code?: string }) => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  });
  if (mdx) {
    const collections = path.resolve('source.config.ts');
    plugins.push(
      mdx.default(
        existsSync(collections) ? run<Record<string, unknown>>(collections, plugins) : {},
      ),
    );
  }
  return run<T>(file, plugins);
}

async function loadAstro<T>(file: string): Promise<T> {
  const { sync } = await import('astro');
  const { getViteConfig } = await import('astro/config');
  // the plugins of Astro need its own Vite
  const vite = createRequire(import.meta.resolve('astro/package.json')).resolve('vite');
  const { createServer, createServerModuleRunner } = (await import(
    pathToFileURL(vite).href
  )) as typeof import('vite');

  // where the development server of Astro reads the content
  const astro = { cacheDir: './.astro', logLevel: 'silent' } as const;
  await sync(astro);
  const config = getViteConfig(
    {
      server: { middlewareMode: true, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true, include: [] },
    },
    astro,
  );
  const server = await createServer({
    ...(await config({ mode: 'production', command: 'serve' })),
    configFile: false,
  });
  try {
    return await createServerModuleRunner(server.environments.ssr, { hmr: false }).import(file);
  } finally {
    await server.close();
  }
}

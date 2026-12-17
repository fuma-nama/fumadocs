import fs from 'node:fs/promises';
import type { Agent, LanguageModel, OutputInterface, ToolLoopAgentSettings, ToolSet } from 'ai';
import type { LoaderOutput } from 'fumadocs-core/source';
import { importModule } from './site';
import type { PreparedTask, Task } from './task';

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
  /** The content loaders of the site. The agent can list and read their pages. */
  source: Source | Source[];
  /** An AI Gateway model id, or a model of an AI SDK provider. */
  model?: LanguageModel;
  /**
   * The folders, files and globs that the agent can edit, relative to the root of the repository: your pages, and what they use, like components and images. Globs leave out hidden files.
   *
   * A push that only changes these files starts no run.
   */
  include: string[];
  /**
   * The folders, files and globs to leave alone, like tests and generated pages, relative to the root of the repository. Globs leave out hidden files.
   *
   * Their changes start no run, and the agent can't edit them. An entry can't take files back with `!`.
   */
  ignore?: string[];
  /** parts of a config from packages, they come before your own */
  plugins?: FactoryPlugin[];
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
export type FactoryPlugin = Partial<Pick<FactoryConfig, 'include' | 'ignore' | 'checks' | 'tools'>>;

/** a config with its plugins merged */
export interface LoadedConfig
  extends Omit<FactoryConfig, 'plugins' | keyof FactoryPlugin>, Required<FactoryPlugin> {}

export function defineConfig(config: FactoryConfig): FactoryConfig {
  return config;
}

/** the default export of `factory.config.ts` in the current directory, loaded with `factory.vite.ts` */
export async function loadConfig(): Promise<LoadedConfig> {
  const files = await fs.readdir('.');
  const name = files.find((file) => /^factory\.config\.m?[jt]s$/.test(file));
  if (!name)
    throw new Error(
      `no \`factory.config.ts\` in ${process.cwd()}, create it with \`npx @fumadocs/cli feature factory\`, or merge the branch that has it`,
    );
  const { default: config } = await importModule<{ default?: FactoryConfig }>(name).catch(
    (cause: Error) => {
      throw new Error(`can't load \`${name}\`: ${cause.message}`, { cause });
    },
  );
  if (!config?.source || !config.include)
    throw new Error(`\`${name}\` has no default export with \`source\` and \`include\``);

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

/** the config for a task, a setup has to make it load first */
export async function configFor(kind: Task['kind']): Promise<LoadedConfig> {
  if (kind !== 'init') return loadConfig();
  return loadConfig().catch(() => ({
    source: [],
    include: [],
    ignore: [],
    checks: [],
    tools: () => ({}),
  }));
}

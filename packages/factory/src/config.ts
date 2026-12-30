import fs from 'node:fs/promises';
import type { LanguageModel, OutputInterface, ToolLoopAgentSettings, ToolSet } from 'ai';
import type { HookContext } from './hooks';
import { integration } from './integrations';
import type { Jobs } from './jobs';
import { type Knowledge, toolsOf } from './knowledge';
import { importModule } from './site';
import type { SourceInput } from './source';
import { isSiteConfig, type PreparedTask, type Task } from './task';

export type Awaitable<T> = T | Promise<T>;

export type AgentSettings = ToolLoopAgentSettings<
  never,
  ToolSet,
  Record<string, unknown>,
  OutputInterface
>;

export interface FactoryConfig {
  /** The pages of the site, or a function that returns them. They are loaded after the edits, to find mistakes. */
  source?: SourceInput | SourceInput[];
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
  /** What the agent can look things up in, next to the repository, by name. It can search the web with models of AI Gateway, unless `web` is `false`. */
  knowledge?: Knowledge;
  /** Work on the docs that starts on its own, by name. `sync` updates them for each push, and sites with Fumadocs have the weekly job `upgrade`, which upgrades its packages. */
  jobs?: Jobs;
  /** More tools for the agent, next to its shell. Called once, when the agent starts. */
  tools?: () => Awaitable<ToolSet>;
  /** Changes the settings of the agent, like its `reasoning`. */
  agent?: (settings: AgentSettings) => AgentSettings;
  /**
   * When to end a run early, on every machine. Its edits until then are kept.
   *
   * `steps` are the answers of the model, and `spend` is in USD. Only AI Gateway reports the price of a call, with other providers set `steps`.
   *
   * @defaultValue `{ steps: 2000, minutes: 60, spend: 5 }`
   */
  limits?: Partial<PreparedTask['limits']>;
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
export interface FactoryPlugin extends Partial<
  Pick<FactoryConfig, 'include' | 'ignore' | 'checks' | 'knowledge' | 'jobs' | 'tools'>
> {
  name: string;
  /** Instructions for the agent in every run, in Markdown. */
  instructions?: string;
  /** Runs before the agent starts, like to generate API pages for it. Its files in `include` and `ignore` are part of the pull request. An error ends the run. */
  beforeAgent?: (context: HookContext) => Awaitable<void>;
  /** Runs when the agent is done, and before the checks, like to translate the pages. When a check fails, it runs again after the fix. Its files in `include` and `ignore` are part of the pull request. An error counts as a failed check. */
  afterAgent?: (context: HookContext) => Awaitable<void>;
}

/** a config with its plugins merged */
export interface LoadedConfig
  extends
    Omit<FactoryConfig, keyof FactoryPlugin>,
    Required<Omit<FactoryPlugin, 'name' | 'beforeAgent' | 'afterAgent'>> {
  /** with the one of the integration */
  plugins: FactoryPlugin[];
}

export function defineConfig(config: FactoryConfig): FactoryConfig {
  return config;
}

/** the default export of `factory.config.ts` in the current directory, loaded with `factory.vite.ts` */
export async function loadConfig(): Promise<LoadedConfig> {
  const files = await fs.readdir('.');
  const name = files.find(isSiteConfig);
  if (!name)
    throw new Error(
      `no \`factory.config.ts\` in ${process.cwd()}, create it with \`npx @fumadocs/cli feature factory\` on a Fumadocs site, or \`npx @fumadocs/factory run --init --model <id>\` on any other. If a setup pull request has it, merge that first`,
    );
  const { default: config } = await importModule<{ default?: FactoryConfig }>(name).catch(
    (cause: Error) => {
      throw new Error(`can't load \`${name}\`: ${cause.message}`, { cause });
    },
  );
  if (!config?.include) throw new Error(`\`${name}\` has no default export with \`include\``);
  // it would upgrade the packages of a site that turned it off
  if ('upgrade' in config)
    throw new Error(
      `\`upgrade\` of \`${name}\` is a job now: remove it, and set \`jobs: { upgrade: false }\` if it was \`false\``,
    );
  const loaded = await merge(config);
  if (loaded.jobs.sync)
    throw new Error(
      `\`sync\` of \`${name}\` is the job for pushes: rename yours, or set \`jobs: { sync: false }\` to turn it off`,
    );
  return loaded;
}

async function merge({ plugins = [], ...own }: FactoryConfig): Promise<LoadedConfig> {
  const { plugin } = await integration();
  if (plugin) plugins = [plugin, ...plugins];
  const parts: Partial<FactoryPlugin>[] = [...plugins, own];
  const loaded: LoadedConfig = {
    ...own,
    plugins,
    include: [],
    ignore: [],
    checks: [],
    knowledge: {},
    jobs: {},
    async tools() {
      const tools = toolsOf(loaded.knowledge);
      for (const part of parts) Object.assign(tools, await part.tools?.());
      return tools;
    },
    instructions: '',
  };
  for (const { include = [], ignore = [], checks = [], knowledge, jobs, instructions } of parts) {
    if (instructions) loaded.instructions += `${loaded.instructions && '\n\n'}${instructions}`;
    loaded.include.push(...include);
    loaded.ignore.push(...ignore);
    loaded.checks.push(...checks);
    Object.assign(loaded.knowledge, knowledge);
    Object.assign(loaded.jobs, jobs);
  }
  return loaded;
}

/** the config for a task, a setup has to make it load first */
export async function configFor(kind: Task['kind']): Promise<LoadedConfig> {
  // a new site is only in its pull request until the merge
  if (kind !== 'init' && kind !== 'create') return loadConfig();
  return loadConfig().catch(() => merge({ include: [] }));
}

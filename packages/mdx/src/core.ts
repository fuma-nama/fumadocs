import path from 'node:path';
import { statSync } from 'node:fs';
import type { VFile } from 'vfile';
import type { GlobalConfig } from '@/config/define';
// type-only: `@/macro/eval` pulls in build-time deps
import type { DocCollectionItem, MacroCollector } from './macro/eval';

type Awaitable<T> = T | Promise<T>;

export interface PluginContext {
  core: Core;
}

export type CompilationContext<Collection> = PluginContext & TransformOptions<Collection>;

export interface TransformOptions<Collection> {
  collection: Collection;
  filePath: string;
  source: string;
}

export interface Plugin {
  name?: string;

  /**
   * on config loaded/updated
   */
  config?: (this: PluginContext, config: GlobalConfig) => Awaitable<void | GlobalConfig>;

  doc?: {
    /**
     * Transform `vfile` on compilation stage
     */
    vfile?: (this: CompilationContext<DocCollectionItem>, file: VFile) => Awaitable<VFile | void>;
  };
}

export type PluginOption = Awaitable<Plugin | PluginOption[] | false | undefined>;

/** what a run tells the bundler, which runs it again when one of them changes */
export interface CompilerOptions {
  addDependency: (file: string) => void;
  /** an import that didn't resolve: the bundler resolves it, to depend on the paths its resolver looked at */
  addUnresolved?: (context: string, request: string) => void;
}

export interface EvaluateOptions {
  /** transform the code of a module in the graph, `null` keeps it */
  transform?: (code: string, file: string) => string | null;
  /** told the files the run depends on, also when it fails */
  compiler?: CompilerOptions;
}

/**
 * Run a module with the modules it imports, by the bundler of the integration: TypeScript, JSX and the aliases of
 * the app work like in its code. Packages in `node_modules` run on the runtime as they are.
 *
 * @returns the exports of the module
 */
export type Evaluator = (
  entry: string,
  options?: EvaluateOptions,
) => Promise<Record<string, unknown>>;

/**
 * What a run reported, by absolute path. A file modified after the run started may have been read before the
 * change, so it counts as changed.
 */
export class Dependencies implements CompilerOptions {
  private readonly started = Date.now();
  /** file -> modification time */
  private readonly times = new Map<string, number>();
  private readonly unresolved: { context: string; request: string }[] = [];

  addDependency(file: string): void {
    if (this.times.has(file)) return;
    const time = mtime(file);
    this.times.set(file, time < this.started ? time : NaN);
  }

  addUnresolved(context: string, request: string): void {
    this.unresolved.push({ context, request });
  }

  changed(): boolean {
    for (const [file, time] of this.times) if (mtime(file) !== time) return true;
    return false;
  }

  addTo(compiler: CompilerOptions): void {
    for (const file of this.times.keys()) compiler.addDependency(file);
    for (const { context, request } of this.unresolved) compiler.addUnresolved?.(context, request);
  }

  /** what it reports, for another process to report with the stored result of the run */
  toJSON() {
    return { files: Array.from(this.times.keys()), unresolved: this.unresolved };
  }
}

function mtime(file: string): number {
  // a virtual module, like `\0virtual:page.mdx` in Vite, has no file
  if (file.includes('\0')) return -1;
  return statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? -1;
}

/**
 * Share a run between its callers, each tells its bundler what the run reported. With `watch`, it runs again once one
 * of the files changed, or after it failed: what fixes a failure may be none of them, like the file of an import that
 * didn't resolve.
 */
export function cached<T>(watch: boolean, run: (deps: Dependencies) => Promise<T>) {
  let last: { deps: Dependencies; result: Promise<T>; failed?: true } | undefined;

  return async (compiler: CompilerOptions): Promise<T> => {
    if (!last || (watch && (last.failed || last.deps.changed()))) {
      const deps = new Dependencies();
      const start = () => run(deps);
      // after the run it replaces: runs that write to one place, like the config of the core, end in order
      last = { deps, result: last ? last.result.then(start, start) : start() };
    }
    const current = last;
    try {
      return await current.result;
    } catch (error) {
      current.failed = true;
      throw error;
    } finally {
      current.deps.addTo(compiler);
    }
  };
}

export interface CoreOptions {
  root?: string;
  environment: string;
  plugins?: PluginOption[];
  evaluate?: Evaluator;
  /**
   * @defaultValue source.config.ts
   */
  configPath?: string;

  /**
   * Directory of temporary files and other outputs
   *
   * @defaultValue '.source'
   */
  outDir?: string;
}

export const _Defaults = {
  configPath: 'source.config.ts',
  outDir: '.source',
};

async function getPlugins(pluginOptions: PluginOption[]): Promise<Plugin[]> {
  const plugins: Plugin[] = [];

  for await (const option of pluginOptions) {
    if (!option) continue;
    if (Array.isArray(option)) plugins.push(...(await getPlugins(option)));
    else plugins.push(option);
  }

  return plugins;
}

export function createCore(options: CoreOptions) {
  const root = options.root ? path.resolve(options.root) : process.cwd();
  const outDir = path.resolve(root, options.outDir ?? _Defaults.outDir);
  const configPath = path.resolve(root, options.configPath ?? _Defaults.configPath);
  let config: GlobalConfig;
  let plugins: Plugin[];

  return {
    /**
     * Convenient cache store, reset when config changes
     */
    cache: new Map<string, unknown>(),
    /**
     * Collects the collections declared with `fumadocs-mdx/macro`.
     *
     * Assigned by the bundler adapter when the macro API is enabled, so that every loader of a
     * build shares one collector (and hence one evaluation of each macro module).
     */
    macro: undefined as MacroCollector | undefined,
    /** absolute path */
    get outDir() {
      return outDir;
    },
    /** absolute path */
    get root() {
      return root;
    },
    /** absolute path */
    get configPath() {
      return configPath;
    },
    get environment() {
      return options.environment;
    },
    async init({ config: newConfig }: { config: Awaitable<GlobalConfig> }) {
      config = await newConfig;
      // a new store, the work of the previous config that is still running writes to the old one
      this.cache = new Map();
      plugins = await getPlugins([options.plugins, config.plugins]);

      for (const plugin of plugins) {
        const out = await plugin.config?.call(this.getPluginContext(), config);
        if (out) config = out;
      }
    },
    getConfig(): GlobalConfig {
      return config;
    },
    evaluate(entry: string, evaluateOptions?: EvaluateOptions): Promise<Record<string, unknown>> {
      if (!options.evaluate)
        throw new Error(`the ${options.environment} integration cannot run code like ${entry}`);
      return options.evaluate(entry, evaluateOptions);
    },
    getPlugins() {
      return plugins;
    },
    getPluginContext(): PluginContext {
      return {
        core: this,
      };
    },
    async transformVFile(
      options: TransformOptions<DocCollectionItem>,
      file: VFile,
    ): Promise<VFile> {
      const ctx = {
        ...this.getPluginContext(),
        ...options,
      };

      for (const plugin of plugins) {
        if (plugin.doc?.vfile) file = (await plugin.doc.vfile.call(ctx, file)) ?? file;
      }

      return file;
    },
  };
}

export type Core = ReturnType<typeof createCore>;

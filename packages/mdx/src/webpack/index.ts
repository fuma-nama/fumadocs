import { createCore } from '@/core';
import type { Loader } from '@/loaders/adapter';
import { type ConfigLoader, createStandaloneConfigLoader } from '@/loaders/config';
import { createMdxLoader } from '@/loaders/mdx';
import { MacroCollector } from '@/macro/eval';
import { createNextEvaluator, type NextEvaluatorOptions } from '@/next/evaluate';
import { runsVariable } from '@/next/runs';
import { share, trackEnv } from '@/webpack/share';

export interface WebpackLoaderOptions extends NextEvaluatorOptions {
  type: 'webpack' | 'turbopack';
  /** absolute path */
  configPath: string;
  /** absolute path */
  outDir: string;
  isDev: boolean;

  /**
   * whether the macro API (`fumadocs-mdx/macro`) is enabled
   */
  macro?: boolean;

  /** changes with the installed packages */
  packages?: string;
}

let configLoader: ConfigLoader | undefined;
/** the modules that the config file ran */
let configInputs: string[] = [];

/**
 * the mdx & meta loaders are separate modules, they share this instance (and hence one evaluation of the config and
 * each macro module).
 */
export function getConfigLoader(options: WebpackLoaderOptions): ConfigLoader {
  if (configLoader) return configLoader;
  const evaluate = createNextEvaluator(process.cwd(), options);
  const core = createCore({
    environment: 'webpack',
    outDir: options.outDir,
    configPath: options.configPath,
    async evaluate(entry, evaluateOptions) {
      const out = await evaluate(entry, evaluateOptions);
      if (entry === options.configPath) configInputs = out.inputs;
      return out;
    },
  });

  if (options.macro) {
    core.macro = new MacroCollector({
      root: core.root,
      isDev: options.isDev,
      evaluate: core.evaluate,
    });
  }

  return (configLoader = createStandaloneConfigLoader({
    core,
    mode: options.isDev ? 'dev' : 'production',
  }));
}

/** The loader of content files, content compiles again when a module of the config file changes. */
export function getMdxLoader(options: WebpackLoaderOptions): Loader {
  // a read that Turbopack doesn't see: the URL changes on every build, the output of a loader doesn't depend on it
  const runs = Object.getOwnPropertyDescriptor(process.env, runsVariable)?.value;
  // before the loader reads a variable
  const env = options.type === 'turbopack' ? trackEnv() : undefined;
  const mdx = createMdxLoader(getConfigLoader(options));
  const loader: Loader = {
    async load(input) {
      try {
        return await mdx.load(input);
      } finally {
        for (const file of configInputs) input.compiler.addDependency(file);
      }
    },
  };

  return env && runs ? share(loader, runs, env) : loader;
}

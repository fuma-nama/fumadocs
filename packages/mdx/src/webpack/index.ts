import { createCore } from '@/core';
import { type ConfigLoader, createStandaloneConfigLoader } from '@/loaders/config';
import { MacroCollector } from '@/macro/eval';
import { createNextEvaluator, type NextEvaluatorOptions } from '@/next/evaluate';

export interface WebpackLoaderOptions extends NextEvaluatorOptions {
  type: 'webpack' | 'turbopack';
  /** absolute path */
  configPath: string;
  /** absolute path */
  outDir: string;
  isDev: boolean;
  /** absolute path, emptied for each build: where the loader processes of Turbopack share what they compiled */
  sharedDir?: string;

  /**
   * whether the macro API (`fumadocs-mdx/macro`) is enabled
   */
  macro?: boolean;
}

let configLoader: ConfigLoader | undefined;

/**
 * the mdx & meta loaders are separate modules, they share this instance (and hence one evaluation of the config and
 * each macro module).
 */
export function getConfigLoader(options: WebpackLoaderOptions): ConfigLoader {
  if (configLoader) return configLoader;
  const core = createCore({
    environment: 'webpack',
    outDir: options.outDir,
    configPath: options.configPath,
    evaluate: createNextEvaluator(process.cwd(), options),
    plugins: [{ config: (config) => ({ experimentalBuildCache: options.sharedDir, ...config }) }],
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

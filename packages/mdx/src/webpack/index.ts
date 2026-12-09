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

  /**
   * whether the macro API (`fumadocs-mdx/macro`) is enabled
   */
  macro?: boolean;
  /**
   * of the packages that make the output: Turbopack keeps the output of a loader after an upgrade of the loader or of
   * a package it imports, until its options change. Remove it when https://github.com/vercel/next.js/pull/102355 is
   * in the Next.js versions we support.
   */
  versions?: string[];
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

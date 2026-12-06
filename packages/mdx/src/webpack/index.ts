import { type Core, createCore } from '@/core';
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
}

let core: Core;

/**
 * the mdx & meta loaders are separate modules, they share this instance (and hence one macro
 * collector) so that macro modules aren't evaluated twice.
 */
export function getCore(options: WebpackLoaderOptions) {
  if (core) return core;
  core = createCore({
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

  return core;
}

import { _Defaults, createCore } from '@/core';
import path from 'node:path';
import { existsSync } from 'node:fs';
import type { NodeLoaderOptions } from '.';
import type { InitializeHook, LoadFnOutput, LoadHook, LoadHookContext } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createStandaloneConfigLoader } from '@/loaders/config';
import { toNode } from '@/loaders/adapter';
import { createMdxLoader } from '@/loaders/mdx';
import { createMetaLoader } from '@/loaders/meta';
import { mdxLoaderGlob, metaLoaderGlob } from '@/loaders';
import { MacroCollector } from '@/macro/eval';
import { createRolldownEvaluator } from '@/rolldown/evaluate';
import {
  createMacroMatcher,
  MacroModuleId,
  resolveMacroOptions,
  type ResolvedMacroOptions,
} from '@/macro/options';

let cachedLoaders: LoadHook[] | undefined;

function toNodeMacro(options: ResolvedMacroOptions, root: string): LoadHook {
  const matcher = createMacroMatcher(root, options);

  return async (url, context, nextLoad) => {
    if (!url.startsWith('file:///')) return nextLoad(url, context);

    const file = fileURLToPath(new URL(url));
    if (!matcher(file)) return nextLoad(url, context);

    const loaded = await nextLoad(url, context);
    const code = loaded.source?.toString();

    if (!code || !code.includes(MacroModuleId)) return loaded;

    const { transformMacroModule } = await import('@/macro/transform');
    const result = await transformMacroModule({
      code,
      file,
      root,
      target: 'import',
    });
    if (!result) return loaded;

    // the transform output preserves the input language, keep the original format
    return {
      ...loaded,
      source: result.code,
      shortCircuit: true,
    };
  };
}

export const initialize: InitializeHook<NodeLoaderOptions> = (options) => {
  const tsconfig = path.resolve('tsconfig.json');
  const core = createCore({
    environment: 'node-loader',
    ...options,
    // Node.js cannot run TypeScript with JSX and the aliases of tsconfig. Like tsx, the aliases of the project's
    // tsconfig apply to every module: Rolldown only applies them to the files it includes, not MDX files
    evaluate: createRolldownEvaluator(
      path.resolve(options.outDir ?? _Defaults.outDir),
      existsSync(tsconfig) ? tsconfig : true,
    ),
  });

  const configLoader = createStandaloneConfigLoader({
    core,
    mode: 'production',
  });

  const macroOptions = resolveMacroOptions(options.macro);
  cachedLoaders = [];

  if (macroOptions) {
    const root = process.cwd();
    core.macro = new MacroCollector({
      root,
      isDev: false,
      evaluate: core.evaluate,
    });

    cachedLoaders.push(toNodeMacro(macroOptions, root));
  }

  cachedLoaders.push(toNode(mdxLoaderGlob, createMdxLoader(configLoader)));
  if (!options.disableMetaFile) {
    cachedLoaders.push(toNode(metaLoaderGlob, createMetaLoader(configLoader, {})));
  }
};

export const load: LoadHook = async (url, context, nextLoad) => {
  if (!cachedLoaders) throw new Error('not initialized');
  const hooks = cachedLoaders;

  function run(
    i: number,
    url: string,
    context: LoadHookContext,
  ): LoadFnOutput | Promise<LoadFnOutput> {
    if (i >= hooks.length) {
      return nextLoad(url, context);
    }

    return hooks[i](url, context, (url, ctx) => run(i + 1, url, { ...context, ...ctx }));
  }

  return run(0, url, context);
};

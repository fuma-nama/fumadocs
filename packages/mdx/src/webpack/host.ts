import { createCore } from '@/core';
import type { LoaderInput, LoaderOutput } from '@/loaders/adapter';
import { createStandaloneConfigLoader } from '@/loaders/config';
import { createMdxLoader } from '@/loaders/mdx';
import { MacroCollector } from '@/macro/eval';
import { createNextEvaluator } from '@/next/evaluate';
import type { WebpackLoaderOptions } from '@/webpack';

export interface Request {
  source: string;
  input: Pick<LoaderInput, 'filePath' | 'query' | 'development'>;
}

export interface Response {
  out?: LoaderOutput | null;
  error?: Pick<Error, 'message' | 'stack'>;
  /** the files it read */
  deps: string[];
}

/**
 * Compile content files in this process, with one core and hence one evaluation of the config and each macro module.
 */
export function createHandler(options: WebpackLoaderOptions) {
  const evaluate = createNextEvaluator(process.cwd(), options);
  /** the modules the config file ran, for invalidation */
  let configInputs: string[] = [];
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

  const loader = createMdxLoader(
    createStandaloneConfigLoader({ core, mode: options.isDev ? 'dev' : 'production' }),
  );

  return async ({ source, input }: Request): Promise<Response> => {
    const deps = new Set([options.configPath]);

    try {
      const out = await loader.load({
        ...input,
        getSource: () => source,
        compiler: { addDependency: (file) => deps.add(file) },
      });
      return { out, deps: [...deps, ...configInputs] };
    } catch (error) {
      const { message, stack } = error as Error;
      return { error: { message, stack }, deps: [...deps, ...configInputs] };
    }
  };
}

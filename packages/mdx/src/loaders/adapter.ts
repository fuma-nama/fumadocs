import type { BuildMDXOptions } from '@/loaders/mdx/build';
import type { CompilerOptions } from '@/core';
import type { LoadFnOutput, LoadHook } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
import type { TransformPluginContext } from 'rolldown';
import type { Environment, TransformResult } from 'vite';
import { parse } from 'node:querystring';
import type { LoaderContext } from 'webpack';
import { readFileSync } from 'node:fs';

export interface LoaderInput extends Pick<BuildMDXOptions, 'importsOnly'> {
  development: boolean;
  compiler: CompilerOptions;

  filePath: string;
  query: Record<string, string | string[] | undefined>;
  getSource: () => string | Promise<string>;
}

export interface LoaderOutput {
  code: string;
  /**
   * source map, omit if the transformation has no meaningful mapping.
   */
  map?: unknown;

  /**
   * Only supported in Vite 8.
   *
   * Explicitly define the transformed module type, for unsupported environments, you need to consider the differences between each bundler.
   */
  moduleType?: 'js' | 'json';
}

type Awaitable<T> = T | Promise<T>;

export interface Loader {
  /**
   * Transform input into JavaScript.
   *
   * Returns:
   * - `LoaderOutput`: JavaScript code & source map.
   * - `null`: skip the loader. Fallback to default behaviour if possible, otherwise the adapter will try workarounds.
   */
  load: (input: LoaderInput) => Awaitable<LoaderOutput | null>;

  bun?: {
    /**
     * 1. Bun doesn't allow `null` in loaders.
     * 2. Bun requires sync result to support dynamic require().
     */
    load?: (source: string, input: LoaderInput) => Awaitable<Bun.OnLoadResult>;
  };
}

export function toNode(test: RegExp | undefined, loader: Loader): LoadHook {
  return async (url, _context, nextLoad): Promise<LoadFnOutput> => {
    if (url.startsWith('file:///') && (!test || test.test(url))) {
      const parsedUrl = new URL(url);
      const filePath = fileURLToPath(parsedUrl);

      const result = await loader.load({
        filePath,
        query: Object.fromEntries(parsedUrl.searchParams.entries()),
        async getSource() {
          return await fs.readFile(filePath, 'utf-8');
        },
        development: false,
        compiler: {
          addDependency() {},
        },
      });

      if (result) {
        return {
          source: result.code,
          format: 'module',
          shortCircuit: true,
        };
      }
    }

    return nextLoad(url);
  };
}

export interface ViteLoader {
  transform: (
    this: Pick<TransformPluginContext, 'addWatchFile'> & { environment?: Environment },
    value: string,
    id: string,
  ) => Promise<TransformResult | null>;
}

export function toVite(
  loader: Loader,
  getInput?: () => Pick<LoaderInput, 'importsOnly'>,
): ViteLoader {
  return {
    async transform(value, id) {
      const [file, query = ''] = id.split('?', 2);

      const parsedQuery = parse(query);
      if ('raw' in parsedQuery) {
        return null;
      }

      const result = await loader.load({
        ...getInput?.(),
        filePath: file,
        query: parsedQuery,
        getSource() {
          return value;
        },
        development: this.environment ? this.environment.mode === 'dev' : false,
        compiler: {
          addDependency: (file) => this.addWatchFile(file),
        },
      });

      if (result === null) return null;
      return {
        code: result.code,
        // an empty map tells the bundler there is no mapping, instead of warning about a missing one
        map: (result.map ?? { mappings: '' }) as TransformResult['map'],
        moduleType: result.moduleType,
      };
    },
  };
}

export type WebpackLoader = (
  this: LoaderContext<unknown>,
  source: string,
  callback: LoaderContext<unknown>['callback'],
) => Promise<void>;

/**
 * need to handle the `test` regex in Webpack config instead.
 */
export function toWebpack(loader: Loader): WebpackLoader {
  return async function (source, callback) {
    const resolving: Promise<void>[] = [];
    let result: LoaderOutput | null;
    try {
      result = await loader.load({
        filePath: this.resourcePath,
        query: parse(this.resourceQuery.slice(1)),
        getSource() {
          return source;
        },
        development: this.mode === 'development',
        compiler: {
          addDependency: (file) => this.addDependency(file),
          addUnresolved: (context, request) => {
            resolving.push(new Promise((done) => this.resolve(context, request, () => done())));
          },
        },
      });
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      // reported instead of failing: Turbopack ends the process of a loader that fails, and the next file pays for a
      // new one with its config
      this.emitError(error);
      result = { code: `throw new Error(${JSON.stringify(error.message)});` };
    }

    // the output depends on an import once the bundler tried to resolve it
    await Promise.all(resolving);
    if (result === null) {
      callback(undefined, source);
    } else {
      // without a map, the bundler maps the code to itself and keeps another copy of it
      callback(
        undefined,
        result.code,
        (result.map ?? { version: 3, sources: [], names: [], mappings: '' }) as string,
      );
    }
  };
}

export function toBun(test: RegExp | undefined, loader: Loader) {
  function toResult(output: LoaderOutput | null): Bun.OnLoadResult {
    // it errors, treat this as an exception
    if (!output) return;

    return {
      contents: output.code,
      loader: output.moduleType ?? 'js',
    };
  }

  return (build: Bun.PluginBuilder) => {
    // the bundler (`Bun.build`) doesn't resolve an import with a query by itself
    build.onResolve({ filter: test ?? /.+/ }, (args) => {
      if (args.path.includes('?'))
        return { path: path.resolve(path.dirname(args.importer), args.path) };
    });

    // avoid using async here, because it will cause dynamic require() to fail
    build.onLoad({ filter: test ?? /.+/ }, (args) => {
      const [filePath, query = ''] = args.path.split('?', 2);
      const input: LoaderInput = {
        async getSource() {
          return Bun.file(filePath).text();
        },
        query: parse(query),
        filePath,
        development: false,
        compiler: {
          addDependency() {},
        },
      };

      if (loader.bun?.load) {
        return loader.bun.load(readFileSync(filePath, 'utf-8'), input);
      }

      const result = loader.load(input);
      if (result instanceof Promise) {
        return result.then(toResult);
      }
      return toResult(result);
    });
  };
}

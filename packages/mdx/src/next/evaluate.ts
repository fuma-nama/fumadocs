import module from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type * as Swc from 'next/dist/build/swc';
import type * as JsConfig from 'next/dist/build/load-jsconfig';
import type { NextConfig } from 'next';
import type * as ConfigShared from 'next/dist/server/config-shared';
import type { NextConfigComplete } from 'next/dist/server/config-shared';
import type { EvaluateOptions, Evaluator } from '@/core';
import { NodeModulesRegex } from '@/macro/options';
import { withEnvCopy } from '@/utils/env';

/** the options of the Next.js config that the compiler reads */
export type NextEvaluatorOptions = Pick<NonNullable<NextConfig['typescript']>, 'tsconfigPath'> &
  Pick<NonNullable<NextConfig['experimental']>, 'useTypeScriptCli'>;

/** the options a Next.js config sets, Turbopack only passes defined values to loaders */
export function getEvaluatorOptions({
  typescript,
  experimental,
}: NextConfig): NextEvaluatorOptions {
  const options: NextEvaluatorOptions = {};
  if (typescript?.tsconfigPath !== undefined) options.tsconfigPath = typescript.tsconfigPath;
  if (experimental?.useTypeScriptCli !== undefined)
    options.useTypeScriptCli = experimental.useTypeScriptCli;
  return options;
}

interface Evaluation extends EvaluateOptions {
  compile: (code: string, file: string) => string;
}

const require = module.createRequire(import.meta.url);
const QueryKey = 'fumadocs-eval';
const evaluations = new Map<string, Evaluation>();
let registered = false;

/**
 * Compile with the SWC of Next.js and the aliases of its tsconfig like `next/jest`, then run the modules on Node.js:
 * Turbopack cannot run code for its loaders.
 */
export function createNextEvaluator(root: string, options: NextEvaluatorOptions): Evaluator {
  let compiler: Promise<Evaluation['compile']> | undefined;

  return async (entry, evaluateOptions) => {
    const compile = await (compiler ??= createCompiler(root, options));
    if (!registered) {
      registered = true;
      module.registerHooks({ resolve, load });
    }

    const id = randomUUID();
    // kept for the `import()` of its modules that run later, like in an async `mdxOptions`: Node.js keeps the modules too
    evaluations.set(id, { ...evaluateOptions, compile });
    return import(/* turbopackIgnore: true */ withId(pathToFileURL(entry).href, id));
  };
}

async function createCompiler(
  root: string,
  { tsconfigPath, useTypeScriptCli }: NextEvaluatorOptions,
): Promise<Evaluation['compile']> {
  const swc: typeof Swc = require('next/dist/build/swc');
  const { default: loadJsConfig }: typeof JsConfig = require('next/dist/build/load-jsconfig');
  const { defaultConfig }: typeof ConfigShared = require('next/dist/server/config-shared');
  const [, { jsConfig, resolvedBaseUrl }] = await Promise.all([
    swc.loadBindings(),
    // it only reads these options, and starts the TypeScript CLI before its first `await`
    withEnvCopy(() =>
      loadJsConfig(root, {
        typescript: { tsconfigPath: tsconfigPath ?? defaultConfig.typescript?.tsconfigPath },
        experimental: {
          useTypeScriptCli: useTypeScriptCli ?? defaultConfig.experimental?.useTypeScriptCli,
        },
      } as NextConfigComplete),
    ),
  ]);
  const paths = jsConfig?.compilerOptions.paths;
  const aliases = resolvedBaseUrl && paths ? { baseUrl: resolvedBaseUrl.baseUrl, paths } : {};

  return (code, file) =>
    swc.transformSync(code, {
      filename: file,
      jsc: {
        parser: /\.[cm]?tsx?$/.test(file)
          ? { syntax: 'typescript', tsx: file.endsWith('x') }
          : { syntax: 'ecmascript', jsx: true },
        transform: { react: { runtime: 'automatic' } },
        target: 'esnext',
        ...aliases,
      },
      module: { type: 'es6' },
      isModule: true,
    }).code;
}

function withId(url: string, id: string): string {
  const out = new URL(url);
  out.searchParams.set(QueryKey, id);
  return out.href;
}

/** the id of the evaluation that `url` belongs to */
function idOf(url: string | undefined): string | undefined {
  if (!url?.startsWith('file:')) return;
  const id = new URL(url).searchParams.get(QueryKey);
  if (id && evaluations.has(id)) return id;
}

const resolve: module.ResolveHookSync = (specifier, context, nextResolve) => {
  if (idOf(specifier)) return { url: specifier, shortCircuit: true };
  const id = idOf(context.parentURL);
  if (!id) return nextResolve(specifier, context);

  const { compiler } = evaluations.get(id)!;
  const parent = fileURLToPath(context.parentURL!);
  let url: string;
  try {
    url =
      specifier.startsWith('.') || path.isAbsolute(specifier)
        ? pathToFileURL(resolveFile(specifier, parent)).href
        : nextResolve(specifier, context).url;
  } catch (error) {
    compiler?.addUnresolved?.(path.dirname(parent), specifier);
    throw error;
  }
  // packages and CommonJS files run as they are, the other modules of the app are compiled into ES modules
  if (!url.startsWith('file:')) return { url, shortCircuit: true };
  if (NodeModulesRegex.test(url)) {
    // the manifest stands for the package, like in the snapshots of webpack: an upgrade changes it
    const manifest = module.findPackageJSON(specifier, context.parentURL);
    if (manifest) compiler?.addDependency(manifest);
    return { url, shortCircuit: true };
  }
  if (url.endsWith('.cjs')) {
    compiler?.addDependency(fileURLToPath(url));
    return { url, shortCircuit: true };
  }
  return { url: withId(url, id), shortCircuit: true };
};

const load: module.LoadHookSync = (url, context, nextLoad) => {
  const id = idOf(url);
  if (!id) return nextLoad(url, context);

  const evaluation = evaluations.get(id)!;
  const file = fileURLToPath(url);
  evaluation.compiler?.addDependency(file);
  let code = readFileSync(file, 'utf-8');
  if (file.endsWith('.json')) code = `export default ${code}`;
  else code = evaluation.compile(evaluation.transform?.(code, file) ?? code, file);

  return { format: 'module', source: code, shortCircuit: true };
};

/**
 * Resolve a path like Node.js `require()` with TypeScript files, which find `./file` without its extension. Like
 * TypeScript, `./file.js` can import `file.ts` when there's no `file.js`.
 */
function resolveFile(specifier: string, parent: string): string {
  const extensions = require.extensions;
  const added: string[] = [];
  for (const ext of ['.ts', '.tsx', '.mts', '.cts', '.jsx']) {
    if (ext in extensions) continue;
    extensions[ext] = extensions['.js'];
    added.push(ext);
  }

  const { resolve } = module.createRequire(parent);
  try {
    return resolve(specifier);
  } catch (error) {
    const name = specifier.replace(/\.[cm]?jsx?$/, '');
    if (name === specifier) throw error;
    return resolve(name);
  } finally {
    for (const ext of added) delete extensions[ext];
  }
}

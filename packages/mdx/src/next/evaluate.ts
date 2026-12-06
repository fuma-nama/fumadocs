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

export interface NextEvaluatorOptions {
  /** `typescript.tsconfigPath` of the Next.js config */
  tsconfigPath?: string;
  /** `experimental.useTypeScriptCli` of the Next.js config */
  useTypeScriptCli?: boolean;
}

/** the options a Next.js config sets, Turbopack only passes defined values to loaders */
export function getEvaluatorOptions({
  typescript,
  experimental,
}: NextConfig = {}): NextEvaluatorOptions {
  const options: NextEvaluatorOptions = {};
  if (typescript?.tsconfigPath !== undefined) options.tsconfigPath = typescript.tsconfigPath;
  if (experimental?.useTypeScriptCli !== undefined)
    options.useTypeScriptCli = experimental.useTypeScriptCli;
  return options;
}

interface Evaluation extends EvaluateOptions {
  entry: string;
  compile: (code: string, file: string) => string;
  inputs: Set<string>;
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
      if (!module.registerHooks)
        throw new Error('fumadocs-mdx needs Node.js 22.15 or later to run code on Next.js');
      registered = true;
      module.registerHooks({ resolve, load });
    }

    const id = randomUUID();
    const evaluation: Evaluation = { ...evaluateOptions, entry, compile, inputs: new Set() };
    evaluations.set(id, evaluation);
    try {
      const exports = await import(
        /* turbopackIgnore: true */ withId(pathToFileURL(entry).href, id)
      );
      return { exports, inputs: Array.from(evaluation.inputs) };
    } finally {
      evaluations.delete(id);
    }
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
    // it only reads these options
    loadJsConfig(root, {
      typescript: { tsconfigPath },
      experimental: {
        useTypeScriptCli: useTypeScriptCli ?? defaultConfig.experimental?.useTypeScriptCli,
      },
    } as NextConfigComplete),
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

function evaluationOf(url: string | undefined): [string, Evaluation] | undefined {
  if (!url?.startsWith('file:')) return;
  const id = new URL(url).searchParams.get(QueryKey);
  const evaluation = id && evaluations.get(id);
  if (evaluation) return [id!, evaluation];
}

const resolve: module.ResolveHookSync = (specifier, context, nextResolve) => {
  // the entry as is, its code replaces the file
  if (evaluationOf(specifier)) return { url: specifier, shortCircuit: true };
  const parent = evaluationOf(context.parentURL);
  if (!parent) return nextResolve(specifier, context);

  const url =
    specifier.startsWith('.') || path.isAbsolute(specifier)
      ? pathToFileURL(resolveFile(specifier, fileURLToPath(context.parentURL!))).href
      : nextResolve(specifier, context).url;
  // packages run as they are, the other modules of the app are compiled
  if (!url.startsWith('file:') || NodeModulesRegex.test(url)) return { url, shortCircuit: true };
  return { url: withId(url, parent[0]), shortCircuit: true };
};

const load: module.LoadHookSync = (url, context, nextLoad) => {
  const evaluation = evaluationOf(url)?.[1];
  if (!evaluation) return nextLoad(url, context);

  const file = fileURLToPath(url);
  evaluation.inputs.add(file);
  let code =
    file === evaluation.entry && evaluation.code !== undefined
      ? evaluation.code
      : readFileSync(file, 'utf-8');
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

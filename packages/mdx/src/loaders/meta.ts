import type { Loader, LoaderInput, LoaderOutput } from '@/loaders/adapter';
import { parse as parseYaml } from 'yaml';
import { compileCode } from '@/loaders/mdx/code';
import type { MetaData } from 'fumadocs-core/source';
import path from 'node:path';

/** the data of a meta file in JSON or YAML */
function parseData(filePath: string, source: string): MetaData {
  try {
    if (filePath.endsWith('.json')) return JSON.parse(source);
    if (filePath.endsWith('.yaml')) return parseYaml(source);
  } catch (e) {
    throw new Error(`invalid data in ${filePath}`, { cause: e });
  }

  throw new Error('Unknown file type ' + filePath);
}

/** meta files of a collection are imported with the macro id of the collection */
function isCollectionFile({ query }: LoaderInput): boolean {
  return typeof query.macro_id === 'string';
}

const codeRegex = /\.[jt]sx?$/;

/**
 * load meta files, fallback to bundler's built-in plugins for other files. A meta file in code runs in the app, the
 * runtime reads its data from its exports.
 */
export function createMetaLoader(
  resolve: {
    json?: 'json' | 'js';
  } = {},
): Loader {
  const { json: resolveJson = 'js' } = resolve;

  function onMeta(source: string, filePath: string): LoaderOutput {
    if (codeRegex.test(filePath))
      return { moduleType: 'js', code: compileCode(source, filePath.endsWith('x') ? 'tsx' : 'ts') };

    const value = parseData(filePath, source);
    return resolveJson === 'json' && filePath.endsWith('.json')
      ? { moduleType: 'json', code: JSON.stringify(value) }
      : { moduleType: 'js', code: `export default ${JSON.stringify(value)}` };
  }

  return {
    async load(input) {
      if (!isCollectionFile(input)) return null;
      return onMeta(await input.getSource(), input.filePath);
    },
    bun: {
      load(source, input) {
        if (isCollectionFile(input)) {
          const out = onMeta(source, input.filePath);
          return { contents: out.code, loader: out.moduleType };
        }

        // modules in code load like other modules
        if (codeRegex.test(input.filePath))
          return { contents: source, loader: path.extname(input.filePath).slice(1) as Bun.Loader };
        return {
          loader: 'object',
          exports: parseData(input.filePath, source) as Record<string, unknown>,
        };
      },
    },
  };
}

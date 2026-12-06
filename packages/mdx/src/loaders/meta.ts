import type { Loader, LoaderInput } from '@/loaders/adapter';
import type { ConfigLoader } from '@/loaders/config';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import type { MetaCollectionItem } from '@/config/build';
import { compileCode, runModule } from '@/loaders/mdx/code';
import { parse as parseCode } from '@fumari/oxc-wasm';
import { slash } from '@/utils/codegen';
import { getStaticParams, type MetaData, type Params } from 'fumadocs-core/source';
import fs from 'node:fs/promises';
import { metaModule } from '../../../shared/frontmatter-code';
import path from 'node:path';
import type { Core } from '@/core';

const querySchema = z.looseObject({
  collection: z.string().optional(),
  workspace: z.string().optional(),
  macro_id: z.string().optional(),
});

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

/** read the `staticParams` of a meta file in `dir`, by its path without the extension, like `[framework]/meta` */
async function readStaticParams(
  core: Core,
  dir: string,
  file: string,
  addDependency: (file: string) => void,
): Promise<Params[] | undefined> {
  for (const ext of ['.json', '.yaml', '.ts', '.js', '.tsx', '.jsx']) {
    const metaFile = path.join(dir, file + ext);
    addDependency(metaFile);
    let content: string;
    try {
      content = await fs.readFile(metaFile, 'utf-8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    const data = /\.[jt]sx?$/.test(metaFile)
      ? metaModule(await runModule(core, metaFile, undefined, addDependency)).data
      : parseData(metaFile, content);
    return data?.staticParams;
  }
}

/**
 * The params of a file in `dir` by {@link getStaticParams}, it reads the meta files of the folders before.
 */
export async function readFileParams(
  core: Core,
  dir: string,
  filePath: string,
  staticParams: Params[] | undefined,
  addDependency: (file: string) => void,
): Promise<Params[] | undefined> {
  const file = slash(path.relative(dir, filePath));
  const lists = new Map<string, Params[] | undefined>();
  getStaticParams(file, { readStaticParams: (meta) => void lists.set(meta, undefined) });
  await Promise.all(
    Array.from(lists.keys(), async (meta) => {
      lists.set(meta, await readStaticParams(core, dir, meta, addDependency));
    }),
  );
  return getStaticParams(file, { staticParams, readStaticParams: (meta) => lists.get(meta) });
}

function collectionQuery({ query }: LoaderInput): z.infer<typeof querySchema> | undefined {
  const parsed = querySchema.safeParse(query);
  if (
    parsed.success &&
    (parsed.data.collection !== undefined || parsed.data.macro_id !== undefined)
  )
    return parsed.data;
}

/**
 * The module of a meta file in code, its default export reads the data from the code: a function of the params of its
 * folder is `_dataCode`, and `staticParams` can be a named export.
 */
function metaCode(
  filePath: string,
  source: string,
  { data, dataAt }: ReturnType<typeof metaModule>,
): string {
  const lang = /x$/.test(filePath) ? 'tsx' : 'ts';
  const statement = parseCode(source, lang).body.find(
    (node) => node.type === 'ExportDefaultDeclaration',
  );
  let rest = source;
  const members: string[] = [];
  if (statement) {
    const meta = `(${source.slice(statement.declaration.start, statement.declaration.end)})`;
    rest = source.slice(0, statement.start) + source.slice(statement.end);
    members.push(dataAt ? `_dataCode: ${meta}` : `...${meta}`);
  }
  if (data.staticParams) members.push(`staticParams: ${JSON.stringify(data.staticParams)}`);
  return compileCode(`${rest}\nexport default { ${members.join(', ')} };`, lang);
}

/**
 * load meta files, fallback to bundler's built-in plugins when ?collection is unspecified.
 */
export function createMetaLoader(
  { getCore }: ConfigLoader,
  resolve: {
    json?: 'json' | 'js';
    yaml?: 'js';
  } = {},
): Loader {
  const { json: resolveJson = 'js' } = resolve;

  /** the code of a meta file in a collection */
  async function onMeta(
    source: string,
    { filePath, compiler }: LoaderInput,
    { collection: collectionName, workspace, macro_id: macroId }: z.infer<typeof querySchema>,
  ) {
    let core = await getCore();
    // macro collections live on the root core, read it before switching to a workspace
    const macro = core.macro;
    if (workspace) {
      core = core.getWorkspaces().get(workspace) ?? core;
    }

    let metaCollection: MetaCollectionItem | undefined;
    if (macro && macroId !== undefined) {
      const resolved = await macro.resolve(macroId);
      for (const input of resolved.inputs) compiler.addDependency(input);

      const item = resolved.collection;
      if (item.type === 'docs') metaCollection = item.meta;
      else if (item.type === 'meta') metaCollection = item;
    } else if (collectionName) {
      const collection = core.getCollection(collectionName);

      switch (collection?.type) {
        case 'meta':
          metaCollection = collection;
          break;
        case 'docs':
          metaCollection = collection.meta;
          break;
      }
    }

    const transform = (value: MetaData) =>
      metaCollection
        ? core.transformMeta({ collection: metaCollection, filePath, source }, value)
        : value;
    if (!/\.[jt]sx?$/.test(filePath)) {
      const value = await transform(parseData(filePath, source));
      return resolveJson === 'json' && filePath.endsWith('.json')
        ? { moduleType: 'json' as const, code: JSON.stringify(value) }
        : { moduleType: 'js' as const, code: `export default ${JSON.stringify(value)}` };
    }

    // in code, the schema validates the data and the output reads it from the code
    const meta = metaModule(await runModule(core, filePath, undefined, compiler.addDependency));
    if (metaCollection && meta.dataAt) {
      const list = await readFileParams(
        core,
        metaCollection.dir,
        filePath,
        undefined,
        compiler.addDependency,
      );
      for (const params of list ?? []) await transform({ ...meta.data, ...meta.dataAt(params) });
    } else {
      await transform(meta.data);
    }
    return { moduleType: 'js' as const, code: metaCode(filePath, source, meta) };
  }

  return {
    async load(input) {
      const query = collectionQuery(input);
      if (!query) return null;
      return onMeta(await input.getSource(), input, query);
    },
    bun: {
      load(source, input) {
        const query = collectionQuery(input);
        // modules in code load like other modules
        if (!query && /\.[jt]sx?$/.test(input.filePath))
          return { contents: source, loader: path.extname(input.filePath).slice(1) as Bun.Loader };
        if (!query)
          return {
            loader: 'object',
            exports: parseData(input.filePath, source) as Record<string, unknown>,
          };

        return onMeta(source, input, query).then((out) => ({
          contents: out.code,
          loader: out.moduleType,
        }));
      },
    },
  };
}

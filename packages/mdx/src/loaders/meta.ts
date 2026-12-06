import type { Loader, LoaderInput } from '@/loaders/adapter';
import type { ConfigLoader } from '@/loaders/config';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import type { MetaCollectionItem } from '@/config/build';
import { compileCode, pickCode, pickCodeAt, runModule, withoutCode } from '@/loaders/mdx/code';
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

/** the data of a meta file, see {@link metaModule} for modules like `meta.ts` */
async function parse(
  core: Core,
  filePath: string,
  source: string,
  addDependency: (file: string) => void,
): Promise<{ data: MetaData; dataAt?: (params: Params) => MetaData }> {
  if (/\.[jt]sx?$/.test(filePath))
    return metaModule(await runModule(core, filePath, undefined, addDependency));
  return { data: parseData(filePath, source) };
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
    return (await parse(core, metaFile, content, addDependency)).data?.staticParams;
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
 * The module of a meta file in code with the default export of `members`, they read the values in code that aren't
 * data from its default export.
 *
 * @param members - the members by the expression of its default export
 */
function metaCode(filePath: string, source: string, members: (meta: string) => string): string {
  const lang = /x$/.test(filePath) ? 'tsx' : 'ts';
  const statement = parseCode(source, lang).body.find(
    (node) => node.type === 'ExportDefaultDeclaration',
  );
  if (!statement)
    throw new Error(`${filePath}: values that aren't data need the data in \`export default\``);
  const { declaration } = statement;
  return compileCode(
    `${source.slice(0, statement.start)}${source.slice(statement.end)}
export default { ${members(`(${source.slice(declaration.start, declaration.end)})`)} };`,
    lang,
  );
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

    const { data, dataAt } = await parse(core, filePath, source, compiler.addDependency);
    const serialize = (value: unknown) =>
      resolveJson === 'json' && filePath.endsWith('.json')
        ? { moduleType: 'json' as const, code: JSON.stringify(value) }
        : { moduleType: 'js' as const, code: `export default ${JSON.stringify(value)}` };
    if (!metaCollection) return serialize(data);

    const options = { collection: metaCollection, filePath, source };
    let out: Record<string, unknown>;
    let members: ((meta: string) => string) | undefined;
    if (dataAt) {
      // the data in each folder of its params
      const { dir } = metaCollection;
      const at: Record<string, unknown> = {};
      const keysAt = new Map<string, Set<string>>();
      const list = await readFileParams(core, dir, filePath, undefined, compiler.addDependency);
      for (const params of list ?? []) {
        const key = JSON.stringify(params);
        const keys = new Set<string>();
        const value = dataAt(params);
        at[key] = withoutCode(
          filePath,
          value as Record<string, unknown>,
          (await core.transformMeta(options, { ...data, ...value })) as Record<string, unknown>,
          keys,
        );
        if (keys.size > 0) keysAt.set(key, keys);
      }
      out = { ...data, _dataAt: at };
      if (keysAt.size > 0)
        members = (meta) =>
          `_dataCode: (params) => ${pickCodeAt(keysAt)}[JSON.stringify(params)]?.(${meta}(params))`;
    } else {
      const keys = new Set<string>();
      out = withoutCode(
        filePath,
        data as Record<string, unknown>,
        (await core.transformMeta(options, data)) as Record<string, unknown>,
        keys,
      );
      if (keys.size > 0) members = (meta) => `...${pickCode(keys)}(${meta})`;
    }

    if (!members) return serialize(out);
    return {
      moduleType: 'js' as const,
      code: metaCode(filePath, source, (meta) => `...${JSON.stringify(out)}, ${members(meta)}`),
    };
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

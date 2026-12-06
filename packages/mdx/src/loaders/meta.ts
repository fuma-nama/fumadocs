import type { Loader, LoaderInput } from '@/loaders/adapter';
import type { ConfigLoader } from '@/loaders/config';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import type { MetaCollectionItem } from '@/config/build';
import { pickCode, runModule, withoutCode } from '@/loaders/mdx/code';
import { parse as parseCode } from '@fumari/oxc-wasm';
import { slash } from '@/utils/codegen';
import { getStaticParams, type MetaData, type Params } from 'fumadocs-core/source';
import { readFileSync } from 'node:fs';
import { transform } from 'esbuild';
import { metaModule } from '../../../shared/frontmatter-code';
import path from 'node:path';

const querySchema = z.looseObject({
  collection: z.string().optional(),
  workspace: z.string().optional(),
  macro_id: z.string().optional(),
});

/** the data of a meta file, see {@link metaModule} for modules like `meta.ts` */
function parse(
  filePath: string,
  source: string,
  addDependency: (file: string) => void,
): { data: MetaData; dataAt?: (params: Params) => MetaData } {
  if (/\.[jt]sx?$/.test(filePath)) return metaModule(runModule(filePath, source, addDependency));

  try {
    if (filePath.endsWith('.json')) return { data: JSON.parse(source) };
    if (filePath.endsWith('.yaml')) return { data: parseYaml(source) };
  } catch (e) {
    throw new Error(`invalid data in ${filePath}`, { cause: e });
  }

  throw new Error('Unknown file type ' + filePath);
}

/** read the `staticParams` of a meta file in `dir`, by its path without the extension, like `[framework]/meta` */
export function readStaticParams(
  dir: string,
  file: string,
  addDependency: (file: string) => void,
): Params[] | undefined {
  for (const ext of ['.json', '.yaml', '.ts', '.js', '.tsx', '.jsx']) {
    const metaFile = path.join(dir, file + ext);
    addDependency(metaFile);
    let content: string;
    try {
      content = readFileSync(metaFile, 'utf-8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    return parse(metaFile, content, addDependency).data?.staticParams;
  }
}

/** the query of a meta file in either a config collection or a macro collection */
function collectionQuery({ query }: LoaderInput): z.infer<typeof querySchema> | undefined {
  const parsed = querySchema.safeParse(query);
  if (
    parsed.success &&
    (parsed.data.collection !== undefined || parsed.data.macro_id !== undefined)
  )
    return parsed.data;
}

/**
 * The module of a meta file in code, with its default export as `_meta` and the default export of `members`: the
 * values in code that aren't data are read from the code.
 */
async function metaCode(filePath: string, source: string, members: string): Promise<string> {
  const lang = /x$/.test(filePath) ? 'tsx' : 'ts';
  const statement = parseCode(source, lang).body.find(
    (node) => node.type === 'ExportDefaultDeclaration',
  );
  if (!statement)
    throw new Error(`${filePath}: values that aren't data need the data in \`export default\``);
  const out = await transform(
    `${source.slice(0, statement.start)}const _meta = ${source.slice(statement.declaration.start)}
export default { ${members} };`,
    { loader: lang, jsx: 'automatic', format: 'esm', sourcefile: filePath },
  );
  return out.code;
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

    const { data, dataAt } = parse(filePath, source, compiler.addDependency);
    const serialize = (value: unknown) =>
      resolveJson === 'json' && filePath.endsWith('.json')
        ? { moduleType: 'json' as const, code: JSON.stringify(value) }
        : { moduleType: 'js' as const, code: `export default ${JSON.stringify(value)}` };
    if (!metaCollection) return serialize(data);

    const options = { collection: metaCollection, filePath, source };
    const keys = new Set<string>();
    let out: Record<string, unknown>;
    let members: string;
    if (dataAt) {
      // the data in each folder of its params
      const { dir } = metaCollection;
      const at: Record<string, unknown> = {};
      const list = getStaticParams(slash(path.relative(dir, filePath)), {
        readStaticParams: (file) => readStaticParams(dir, file, compiler.addDependency),
      });
      for (const params of list ?? []) {
        const value = dataAt(params);
        at[JSON.stringify(params)] = withoutCode(
          filePath,
          value as Record<string, unknown>,
          (await core.transformMeta(options, { ...data, ...value })) as Record<string, unknown>,
          keys,
        );
      }
      out = { ...data, _dataAt: at };
      members = `_dataCode: (params) => ${pickCode(keys)}(_meta(params))`;
    } else {
      out = withoutCode(
        filePath,
        data as Record<string, unknown>,
        (await core.transformMeta(options, data)) as Record<string, unknown>,
        keys,
      );
      members = `...${pickCode(keys)}(_meta)`;
    }

    if (keys.size === 0) return serialize(out);
    return {
      moduleType: 'js' as const,
      code: await metaCode(filePath, source, `...${JSON.stringify(out)}, ${members}`),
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
        if (!query)
          return {
            loader: 'object',
            exports: parse(input.filePath, source, () => undefined).data as Record<string, unknown>,
          };

        return onMeta(source, input, query).then((out) => ({
          contents: out.code,
          loader: out.moduleType,
        }));
      },
    },
  };
}

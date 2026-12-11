import type { Params, StaticSource } from 'fumadocs-core/source';
import type { CompiledMDXProperties } from '@/loaders/mdx/build';
import { browserMethods, merge, normalizePath, toDocData, track } from '@/utils/page';
import type {
  DocData,
  MacroClientDoc,
  MacroClientDocCollection,
  MacroClientDocsCollection,
} from './macro';

type Exports = CompiledMDXProperties<{ _frontmatterCode?: (params: Params) => object }>;

interface DocArgs {
  /** the files of the collection by path: their compiled exports, or the import of them */
  entries: Record<string, unknown>;
}

/**
 * @param entry - a page of code written before `client()`: it reads frontmatter from the page, as written in the
 * file, schemas run on the server
 */
function createPage(file: unknown, params: Params | undefined, entry: boolean): MacroClientDoc {
  let loading: ReturnType<typeof track<DocData>> | undefined;

  function read(exports: Exports): DocData {
    const data = toDocData(exports, params);
    if (!entry) return data;
    const { _frontmatterCode: code, ...frontmatter } = exports.frontmatter;
    Object.defineProperties(
      page,
      Object.getOwnPropertyDescriptors(merge(frontmatter, code?.(params ?? {}), data, page)),
    );
    return data;
  }

  function load() {
    if (loading) return loading;
    if (typeof file === 'function')
      return (loading = track((file as () => Promise<Exports>)().then(read)));

    // the file of an eager collection, React `use()` reads it without suspending
    const value = read(file as Exports);
    return (loading = Object.assign(Promise.resolve(value), {
      status: 'fulfilled' as const,
      value,
    }));
  }

  const page: MacroClientDoc = { load, ...browserMethods(load) };
  if (typeof file !== 'function') void load();
  return page;
}

/** the pages of a collection by path, the same page for the same params: it renders what was preloaded */
function createClient({ entries }: DocArgs, entry = false) {
  const pages = new Map<string, MacroClientDoc>();

  return (path: string, params?: Params): MacroClientDoc | undefined => {
    path = normalizePath(path);
    const key = params ? `${path}?${JSON.stringify(params)}` : path;
    let page = pages.get(key);
    if (!page) {
      // the paths of a Vite glob import start with `./`
      const file = Object.hasOwn(entries, path) ? entries[path] : entries[`./${path}`];
      if (file === undefined) return;
      pages.set(key, (page = createPage(file, params, entry)));
    }
    return page;
  };
}

/** a module that passes its collection to `loader()` runs in the browser too, without files */
const toFumadocsSource = (): StaticSource => ({ files: [] });

function getMeta(): never {
  throw new Error('[MDX] meta files are not available in the browser, read them on the server.');
}

export function doc(args: DocArgs) {
  const client: MacroClientDocCollection = { get: createClient(args) };
  return { get: createClient(args, true), client: () => client, entries: [], toFumadocsSource };
}

export function docs(args: DocArgs) {
  const client: MacroClientDocsCollection = { getPage: createClient(args) };
  return {
    getPage: createClient(args, true),
    client: () => client,
    docs: [],
    meta: [],
    getMeta,
    toFumadocsSource,
  };
}

export function meta() {
  return { entries: [], get: getMeta };
}

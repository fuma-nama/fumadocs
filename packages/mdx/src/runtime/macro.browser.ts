import type { Params, Source } from 'fumadocs-core/source';
import type { MDXContent } from 'mdx/types';
import type { CompiledMDXProperties } from '@/loaders/mdx/build';
import { browserMethods, merge, toDocData, track } from '@/utils/page';
import type { DocData } from './macro';

export interface MacroClientDoc<Extra = unknown> {
  /**
   * Load the compiled content.
   *
   * The promise is memoized, it's safe to call in render (e.g. `use(page.load())`).
   */
  load: () => Promise<DocData & Extra>;
  /**
   * Preload the content, so `body` renders without suspending.
   *
   * Call it in your route loader.
   */
  preload: () => Promise<void>;
  /**
   * Component rendering the compiled content.
   *
   * It suspends (React `use()`) until the content is loaded, call `preload()` beforehand to render synchronously.
   */
  body: MDXContent;
}

export interface MacroClientDocCollection<Extra = unknown> {
  /**
   * get a page by its file path (relative to collection directory)
   */
  get: (path: string) => MacroClientDoc<Extra> | undefined;
}

export interface MacroClientDocsCollection<Extra = unknown> {
  /** get a page by its file path, for a file of a dynamic path, its page at `params` */
  getPage: (path: string, params?: Params) => MacroClientDoc<Extra> | undefined;
}

interface DocArgs {
  /** the compiled files by path: the exports of a file, or their import */
  entries: Record<string, unknown>;
}

function createDoc(file: unknown, params: Params | undefined): MacroClientDoc {
  function toData(exports: CompiledMDXProperties) {
    const data = toDocData(exports, params);
    // Client code written before `client()` looks up the entries of the server API, and reads their frontmatter: as
    // the file has it here, the schema of the collection runs on the server.
    const { _frontmatterCode: code, ...frontmatter } = exports.frontmatter as {
      _frontmatterCode?: (params: Params) => object;
    };
    const entry = merge<object>(frontmatter, code?.(params ?? {}), data);
    for (const key of Object.keys(entry)) {
      if (!(key in page))
        Object.defineProperty(page, key, Object.getOwnPropertyDescriptor(entry, key)!);
    }
    return data;
  }
  let loading: ReturnType<typeof track<DocData>> | undefined;

  function load() {
    if (loading) return loading;
    if (typeof file === 'function')
      return (loading = track((file as () => Promise<CompiledMDXProperties>)().then(toData)));

    // already there, React `use()` reads it without suspending
    const value = toData(file as CompiledMDXProperties);
    return (loading = Object.assign(Promise.resolve(value), {
      status: 'fulfilled' as const,
      value,
    }));
  }

  const page: MacroClientDoc = { load, ...browserMethods(load) };
  // the file of an eager collection is loaded from the start
  if (typeof file !== 'function') void load();
  return page;
}

/** the pages of a collection by path, the same page for the same params */
function createClient(files: DocArgs['entries']) {
  const pages = new Map<string, MacroClientDoc>();

  return (path: string, params?: Params): MacroClientDoc | undefined => {
    path = path.replaceAll('\\', '/');
    if (path.startsWith('./')) path = path.slice(2);
    const key = params ? `${path}?${JSON.stringify(params)}` : path;
    let page = pages.get(key);
    if (page) return page;

    // the keys of a glob import are relative paths, with or without `./`
    const file = Object.hasOwn(files, path) ? files[path] : files[`./${path}`];
    if (file === undefined) return;

    pages.set(key, (page = createDoc(file, params)));
    return page;
  };
}

/**
 * In the browser, a collection is its client: the lookups of its server API are the client's, and it has no entries
 * or meta files. A module that also runs on the server, like one that passes `toFumadocsSource()` to `loader()`,
 * still evaluates there.
 */
const toFumadocsSource = (): Source => ({ files: [] });

function getMeta(): never {
  throw new Error(
    '[MDX] the meta files of a collection are not available in the browser, read them on the server: https://fumadocs.dev/docs/mdx/macro#browser',
  );
}

export function doc({ entries }: DocArgs) {
  const client: MacroClientDocCollection = { get: createClient(entries) };
  return { ...client, client: () => client, entries: [], toFumadocsSource };
}

export function docs({ entries }: DocArgs) {
  const client: MacroClientDocsCollection = { getPage: createClient(entries) };
  return { ...client, client: () => client, docs: [], meta: [], getMeta, toFumadocsSource };
}

export function meta() {
  return { entries: [], get: getMeta };
}

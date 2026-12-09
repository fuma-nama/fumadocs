import type { PageData, Params, Source } from 'fumadocs-core/source';
import type { MDXContent } from 'mdx/types';
import type { CompiledMDXProperties } from '@/loaders/mdx/build';
import type { CollectionSchema } from '@/macro';
import { browserMethods, fileInfo, frontmatterAt, merge, toDocData, track } from '@/utils/page';
import type { DocData, FileInfo } from './macro';

export interface MacroClientDoc<Frontmatter = unknown, Extra = unknown> {
  /**
   * Load the compiled content, with its frontmatter.
   *
   * The promise is memoized, it's safe to call in render (e.g. `use(page.load())`).
   */
  load: () => Promise<DocData & Frontmatter & Extra>;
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

export interface MacroClientDocCollection<Frontmatter = unknown, Extra = unknown> {
  /**
   * get a page by its file path (relative to collection directory)
   */
  get: (path: string) => MacroClientDoc<Frontmatter, Extra> | undefined;
}

export interface MacroClientDocsCollection<Frontmatter = unknown, Extra = unknown> {
  /** get a page by its file path, for a file of a dynamic path, its page at `params` */
  getPage: (path: string, params?: Params) => MacroClientDoc<Frontmatter, Extra> | undefined;
}

interface DocArgs {
  /** the compiled files by path: the exports of a file, or their import */
  entries: Record<string, unknown>;
  schema?: CollectionSchema;
}

interface BaseArgs {
  /** the directory of the collection, from the project root */
  base: string;
}

function createDoc(
  file: unknown,
  info: FileInfo,
  schema: CollectionSchema | undefined,
  params: Params | undefined,
  entry: boolean,
): MacroClientDoc {
  function toData(exports: CompiledMDXProperties) {
    const content = toDocData(exports, params);
    const withContent = (frontmatter: object) => {
      const data = merge<DocData>(frontmatter, content);
      if (entry) {
        for (const key of Object.keys(data)) {
          if (!(key in page))
            Object.defineProperty(page, key, Object.getOwnPropertyDescriptor(data, key)!);
        }
      }
      return data;
    };
    const frontmatter = frontmatterAt(exports, params ?? {}, schema, info);
    return frontmatter instanceof Promise
      ? frontmatter.then(withContent)
      : withContent(frontmatter);
  }
  let loading: ReturnType<typeof track<DocData>> | undefined;

  function load() {
    if (loading) return loading;
    const data =
      typeof file === 'function'
        ? (file as () => Promise<CompiledMDXProperties>)().then(toData)
        : toData(file as CompiledMDXProperties);

    return (loading =
      data instanceof Promise
        ? track(data)
        : // already there, React `use()` reads it without suspending
          Object.assign(Promise.resolve(data), { status: 'fulfilled' as const, value: data }));
  }

  const page: MacroClientDoc = { load, ...browserMethods(load) };
  // the entry of an eager collection has its data from the start
  if (entry && typeof file !== 'function') void load();
  return page;
}

/**
 * The pages of a collection for client code, the same page for the same params.
 *
 * @param entries - for the lookups of the server API in the browser, which client code used before `client()`: a
 * page is an entry that has its frontmatter once loaded, not before like on the server
 */
function createClient<Doc extends MacroClientDoc = MacroClientDoc>(
  { base, entries: files, schema }: BaseArgs & DocArgs,
  entries = false,
): (path: string, params?: Params) => Doc | undefined {
  const pages = new Map<string, Doc>();

  return (path, params) => {
    path = path.replaceAll('\\', '/');
    if (path.startsWith('./')) path = path.slice(2);
    const key = params ? `${path}?${JSON.stringify(params)}` : path;
    let page = pages.get(key);
    if (page) return page;

    // the keys of a glob import are relative paths, with or without `./`
    const file = Object.hasOwn(files, path) ? files[path] : files[`./${path}`];
    if (file === undefined) return;

    page = createDoc(file, fileInfo(path, base), schema, params, entries) as Doc;
    pages.set(key, page);
    return page;
  };
}

/**
 * In the browser a collection has its content only, without the entries and meta files of its server API: a module
 * that also runs on the server, like one that passes `toFumadocsSource()` to `loader()`, still evaluates there.
 */
const toFumadocsSource = (): Source => ({ files: [] });

function getMeta(): never {
  throw new Error(
    '[MDX] the meta files of a collection are not available in the browser, read them on the server: https://fumadocs.dev/docs/mdx/macro#browser',
  );
}

export function doc(args: BaseArgs & DocArgs) {
  const client: MacroClientDocCollection = { get: createClient(args) };
  return {
    client: () => client,
    entries: [],
    get: createClient(args, true),
    toFumadocsSource,
  };
}

export function docs({ base, docs }: BaseArgs & { docs: DocArgs }) {
  const args = { base, ...docs };
  const client: MacroClientDocsCollection<PageData> = {
    getPage: createClient<MacroClientDoc<PageData>>(args),
  };
  return {
    client: () => client,
    docs: [],
    meta: [],
    getPage: createClient(args, true),
    getMeta,
    toFumadocsSource,
  };
}

export function meta() {
  return { entries: [], get: getMeta };
}

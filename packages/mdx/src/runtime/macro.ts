import {
  getFolderParams,
  getStaticParams,
  isDynamicPath,
  PathUtils,
  type MetaData,
  type PageData,
  type Params,
  type StaticSource,
  type VirtualFile,
} from 'fumadocs-core/source';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { StructuredData } from 'fumadocs-core/mdx-plugins/remark-structure';
import type { TOCItemType } from 'fumadocs-core/toc';
import type { MDXContent } from 'mdx/types';
import { createElement } from 'react';
import type { CompiledMDXProperties } from '@/loaders/mdx/build';
import type { CollectionSchema } from '@/macro';
import { browserMethods, merge, normalizePath, toDocData, track } from '@/utils/page';
import * as browser from './macro.browser';
import { renderStructuredData } from '../../../shared/structured-data';
import { metaModule, type MetaExports } from '../../../shared/frontmatter-code';

export interface DocData {
  /**
   * Compiled MDX content (as component)
   */
  body: MDXContent;

  /**
   * table of contents generated from content.
   */
  toc: TOCItemType[];

  /**
   * structured data for document search indexing, read without rendering: MDX components stay as tags.
   */
  structuredData: StructuredData;

  /**
   * Raw exports from the compiled MDX file.
   */
  _exports: Record<string, unknown>;
}

export interface FileInfo {
  /**
   * virtualized path for Source API
   */
  path: string;

  /**
   * the file path from the project root
   */
  fullPath: string;
}

export interface DocMethods {
  /**
   * file info
   */
  info: FileInfo;

  /**
   * get document as text.
   *
   * - `type: raw` - read the original content from file system.
   * - `type: processed` - get the processed Markdown content, unless `includeProcessedMarkdown` is disabled on collection config.
   */
  getText: (type: 'raw' | 'processed') => Promise<string>;
}

export interface MetaMethods {
  /**
   * file info
   */
  info: FileInfo;
}

export interface BrowserDocMethods {
  /**
   * Preload the content, so it can be rendered synchronously afterwards.
   *
   * In non-RSC apps, call it in your route loader such that `body` doesn't suspend on render.
   *
   * No-op on collections with `async: false`.
   *
   * @deprecated client code reads pages from `client()` of the collection, and preloads them there
   */
  preload: () => Promise<void>;
}

/** a page of `client()`: the compiled content of a file, loaded on demand */
export interface MacroClientDoc<Extra = unknown> {
  /** Load the content. The promise is memoized, it's safe to call in render (e.g. `use(page.load())`). */
  load: () => Promise<DocData & Extra>;
  /** Preload the content in your route loader, so `body` renders without suspending. */
  preload: () => Promise<void>;
  /** Component rendering the content, it suspends (React `use()`) until the content is loaded. */
  body: MDXContent;
}

export interface MacroClientDocCollection<Extra = unknown> {
  /** get a page by its file path (relative to collection directory) */
  get: (path: string) => MacroClientDoc<Extra> | undefined;
}

export interface MacroClientDocsCollection<Extra = unknown> {
  /** get a page by its file path, for a file of a dynamic path, its page at `params` */
  getPage: (path: string, params?: Params) => MacroClientDoc<Extra> | undefined;
}

interface ClientMethods<Client> {
  /**
   * The collection for client code, like client components: it only has the compiled content of pages. Read
   * frontmatter and meta files on the server.
   */
  client: () => Client;
}

export type MacroDocEntry<Frontmatter = unknown, Extra = unknown> = DocData &
  DocMethods &
  BrowserDocMethods &
  Frontmatter &
  Extra;

export type MacroAsyncDocEntry<Frontmatter = unknown, Extra = unknown> = {
  /**
   * Load the compiled content.
   *
   * The promise is memoized, it's safe to call in render (e.g. `use(entry.load())`).
   */
  load: () => Promise<DocData & Extra>;
  structuredData: () => Promise<StructuredData>;
  /**
   * Component rendering the compiled content.
   *
   * It loads the content lazily and suspends (React `use()`) until available, call `preload()` beforehand to render synchronously.
   *
   * @deprecated client code renders the `body` of a page from `client()` of the collection, the server its loaded `body`
   */
  body: MDXContent;
} & DocMethods &
  BrowserDocMethods &
  Frontmatter;

export type MacroMetaEntry<Data = unknown> = MetaMethods & Data;

export interface MacroDocCollection<Frontmatter = unknown, Extra = unknown> extends ClientMethods<
  MacroClientDocCollection<Extra>
> {
  entries: MacroDocEntry<Frontmatter, Extra>[];

  /**
   * get an entry by its file path (relative to collection directory)
   */
  get: (path: string) => MacroDocEntry<Frontmatter, Extra> | undefined;
  toFumadocsSource: (options?: ToFumadocsSourceOptions) => StaticSource<{
    pageData: MacroDocEntry<Frontmatter, Extra>;
    metaData: MetaData;
  }>;
}

export interface MacroAsyncDocCollection<
  Frontmatter = unknown,
  Extra = unknown,
> extends ClientMethods<MacroClientDocCollection<Extra>> {
  entries: MacroAsyncDocEntry<Frontmatter, Extra>[];

  /**
   * get an entry by its file path (relative to collection directory)
   */
  get: (path: string) => MacroAsyncDocEntry<Frontmatter, Extra> | undefined;
  toFumadocsSource: (options?: ToFumadocsSourceOptions) => StaticSource<{
    pageData: MacroAsyncDocEntry<Frontmatter, Extra>;
    metaData: MetaData;
  }>;
}

export interface MacroMetaCollection<Data = unknown> {
  entries: MacroMetaEntry<Data>[];

  /**
   * get an entry by its file path (relative to collection directory)
   */
  get: (path: string) => MacroMetaEntry<Data> | undefined;
}

interface ToFumadocsSourceOptions {
  /** base directory for virtual file paths */
  baseDir?: string;
}

export interface MacroDocsCollection<
  Frontmatter extends PageData = PageData,
  Meta extends MetaData = MetaData,
  Extra = unknown,
> extends ClientMethods<MacroClientDocsCollection<Extra>> {
  docs: MacroDocEntry<Frontmatter, Extra>[];
  meta: MacroMetaEntry<Meta>[];

  /** get a page by its file path, for a file of a dynamic path, its page at `params` */
  getPage: (path: string, params?: Params) => MacroDocEntry<Frontmatter, Extra> | undefined;
  getMeta: (path: string) => MacroMetaEntry<Meta> | undefined;

  toFumadocsSource: (options?: ToFumadocsSourceOptions) => StaticSource<{
    pageData: MacroDocEntry<Frontmatter, Extra>;
    metaData: MacroMetaEntry<Meta>;
  }>;
}

export interface MacroAsyncDocsCollection<
  Frontmatter extends PageData = PageData,
  Meta extends MetaData = MetaData,
  Extra = unknown,
> extends ClientMethods<MacroClientDocsCollection<Extra>> {
  docs: MacroAsyncDocEntry<Frontmatter, Extra>[];
  meta: MacroMetaEntry<Meta>[];

  /** get a page by its file path, for a file of a dynamic path, its page at `params` */
  getPage: (path: string, params?: Params) => MacroAsyncDocEntry<Frontmatter, Extra> | undefined;
  getMeta: (path: string) => MacroMetaEntry<Meta> | undefined;

  toFumadocsSource: (options?: ToFumadocsSourceOptions) => StaticSource<{
    pageData: MacroAsyncDocEntry<Frontmatter, Extra>;
    metaData: MacroMetaEntry<Meta>;
  }>;
}

type Props = Record<string, unknown>;
type GlobEntries = Record<string, unknown | (() => Promise<unknown>)>;
type LazyGlobEntries = Record<string, () => Promise<unknown>>;

/** the exports of a page that its entry reads before loading, the head of a lazy page has only them */
type PageHead = Pick<CompiledMDXProperties, 'frontmatter' | 'lastModified'>;

/** the exports of a lazy entry, loading them doesn't render its outputs */
type Content = () => Promise<CompiledMDXProperties>;

/** a file of a collection, with its compiled exports or, for a lazy entry, the function that loads them */
type DocFile = Pick<DocMethods, 'info'> & { _exports?: unknown; _content?: Content };

interface CollectionArgs {
  schema?: CollectionSchema;
}

interface DocArgs extends CollectionArgs {
  entries: GlobEntries;
}

interface DocAsyncArgs extends CollectionArgs {
  head: GlobEntries;
  body: LazyGlobEntries;
}

interface MetaArgs extends CollectionArgs {
  entries: GlobEntries;
}

interface BaseArgs {
  /** the directory of the collection, from the project root */
  base: string;
}

function fileInfo(file: string, base: string): FileInfo {
  if (file.startsWith('./')) {
    file = file.slice(2);
  }

  return {
    path: file,
    // `joinPath()` drops leading `../` and `/`, which `base` may contain
    fullPath: !base || base.endsWith('/') ? base + file : `${base}/${file}`,
  };
}

/** Validate the data of a file with the schema of its collection, where the collection is imported. */
async function validate(
  schema: CollectionSchema | undefined,
  data: object,
  info: FileInfo,
  name: string,
): Promise<Record<string, unknown>> {
  if (!schema) return data as Record<string, unknown>;
  const resolved =
    typeof schema === 'function' && !('~standard' in schema)
      ? schema({ path: info.fullPath })
      : (schema as StandardSchemaV1);
  const result = await resolved['~standard'].validate(data);
  if (result.issues) {
    let message = `[MDX] invalid ${name} in ${info.fullPath}:`;
    for (const issue of result.issues) {
      const path = issue.path?.map((segment) =>
        String(typeof segment === 'object' ? segment.key : segment),
      );
      message += `\n- ${path?.join('.') ?? '*'}: ${issue.message}`;
    }
    throw new Error(message);
  }

  return result.value as Record<string, unknown>;
}

/** the `staticParams` of meta files by their paths without extension */
type ReadStaticParams = (meta: string) => Params[] | undefined;

/** an entry of a dynamic file -> its params, and its page or folder at each, by `JSON.stringify(params)` */
const instancesOf = new WeakMap<object, { list: Params[]; at: Map<string, object> }>();

/**
 * Make the instances of a dynamic file when the collection is imported: the loader reads them synchronously, while
 * schemas can validate asynchronously.
 */
async function setInstances(
  entry: object,
  list: Params[],
  at: (params: Params) => Promise<object>,
): Promise<void> {
  const values = await Promise.all(list.map(at));
  const instances = new Map<string, object>();
  for (let i = 0; i < list.length; i++) instances.set(JSON.stringify(list[i]), values[i]);
  instancesOf.set(entry, { list, at: instances });
}

function instanceAt<T>(entry: object, params: Params): T | undefined {
  return instancesOf.get(entry)?.at.get(JSON.stringify(params)) as T | undefined;
}

/** the loader reads the params of its files, which differ from the collection's when it has other files */
function notListed(info: FileInfo, params: Params): never {
  throw new Error(
    `[MDX] ${info.fullPath} doesn't list the params ${JSON.stringify(params)}, pass the files of the collection to the loader as their own source`,
  );
}

/**
 * The entry of a page. Like the loader, a dynamic file makes a page at each params it lists, and a file that nothing
 * lists is a page at its own path, with its frontmatter in code at `{}`.
 */
async function createDoc<Doc extends object>(
  file: DocFile,
  head: PageHead,
  schema: CollectionSchema | undefined,
  readStaticParams: ReadStaticParams,
): Promise<Doc> {
  const {
    frontmatter: { _frontmatterCode: code, ...data },
    lastModified,
  } = head as PageHead & {
    frontmatter: { _frontmatterCode?: (props: Props) => Record<string, unknown> };
  };
  const at = async (params: Params) => {
    const value = await validate(schema, { ...data, ...code?.(params) }, file.info, 'frontmatter');
    return lastModified ? { ...value, lastModified } : value;
  };
  // the data of the entry, which the loader reads `staticParams` from
  const own: PageData = code ? (lastModified ? { ...data, lastModified } : data) : await at({});
  const list = getStaticParams(file.info.path, {
    staticParams: own.staticParams,
    readStaticParams,
  });
  // without code, the frontmatter is the same at every params
  const base = code && !list ? await at({}) : own;
  const entry = createDocAt<Doc>(file, undefined, base);
  if (list)
    await setInstances(entry, list, async (params) =>
      createDocAt(file, params, code ? await at(params) : base),
    );
  return entry;
}

const eagerPreload = async () => {};

/**
 * The page of a file for props, the path params and custom props: its content and outputs render for them.
 *
 * @param base - the data of the page, which the content and outputs replace
 */
function createDocAt<Doc>(file: DocFile, props: Props | undefined, base: object): Doc {
  const { info, _content: content } = file;
  if (!content) {
    const exports = file._exports as CompiledMDXProperties;
    return merge(
      base,
      toDocData(exports, props),
      createDocMethods(info, () => exports, props),
      { preload: eagerPreload } satisfies BrowserDocMethods,
    );
  }

  let exports: CompiledMDXProperties;
  let loading: Promise<DocData> | undefined;
  // memoized and tracked, it can be called in render
  const load = () => (loading ??= track(content().then((v) => toDocData((exports = v), props))));
  return {
    ...base,
    // reading its processed Markdown loads the page too
    ...createDocMethods(info, () => load().then(() => exports), props),
    _content: content,
    load,
    async structuredData() {
      await load();
      const { structuredData } = exports;
      return typeof structuredData === 'function'
        ? renderStructuredData(structuredData, props ?? {})
        : structuredData;
    },
    // entries render in the browser too
    ...browserMethods(load),
  } as Doc;
}

function createDocMethods(
  info: FileInfo,
  load: () => CompiledMDXProperties | Promise<CompiledMDXProperties>,
  props?: Props,
): DocMethods {
  return {
    info,
    async getText(type) {
      if (type === 'raw') {
        const fs = await import('node:fs/promises');

        return await fs.readFile(info.fullPath, 'utf-8');
      }

      const { _markdown: markdown } = await load();
      if (typeof markdown === 'string') return markdown;
      if (markdown) {
        const { renderToMarkdown } = await import('fumadocs-core/server');
        // the components of the page props
        return renderToMarkdown(createElement(markdown, props));
      }

      throw new Error(
        "getText('processed') requires `includeProcessedMarkdown`, which is disabled in your collection config.",
      );
    },
  };
}

/**
 * The entries of meta files, validated before pages read their `staticParams`. A meta file in code runs at `{}`, or
 * in a dynamic folder, at the params of its pages, see `getFolderParams()`.
 */
async function createMetas(base: string, { entries, schema }: MetaArgs) {
  /** the meta files in code of dynamic folders, they run once the params of their pages are known */
  const pending = new Map<MacroMetaEntry, (params: Params) => Promise<object>>();
  const metas: MacroMetaEntry[] = await Promise.all(
    Object.entries(entries).map(async ([k, v]) => {
      const info = fileInfo(k, base);
      const { data, dataAt } = metaModule((typeof v === 'function' ? await v() : v) as MetaExports);
      const at = async (params: Params) => ({
        info,
        ...(await validate(schema, dataAt ? { ...data, ...dataAt(params) } : data, info, 'data')),
      });
      if (!dataAt || !isDynamicPath(info.path)) return at({});
      const entry = { info, ...data };
      pending.set(entry, at);
      return entry;
    }),
  );
  return {
    metas,
    readStaticParams: metaParams(metas),
    async runForPages(pages: DocMethods[]): Promise<void> {
      const folders = getFolderParams(
        pages.map((page) => [page.info.path, instancesOf.get(page)?.list]),
      );
      await Promise.all(
        Array.from(pending, ([entry, at]) => {
          const list = folders.get(PathUtils.dirname(entry.info.path));
          return list && setInstances(entry, list, at);
        }),
      );
    },
  };
}

function createDocs(
  base: string,
  { entries, schema }: DocArgs,
  readStaticParams: ReadStaticParams = () => undefined,
): Promise<MacroDocEntry[]> {
  return Promise.all(
    Object.entries(entries).map(async ([k, v]) => {
      const exports = (typeof v === 'function' ? await v() : v) as CompiledMDXProperties;
      return createDoc<MacroDocEntry>(
        { info: fileInfo(k, base), _exports: exports },
        exports,
        schema,
        readStaticParams,
      );
    }),
  );
}

function createAsyncDocs(
  base: string,
  { head, body, schema }: DocAsyncArgs,
  readStaticParams: ReadStaticParams = () => undefined,
): Promise<MacroAsyncDocEntry[]> {
  return Promise.all(
    Object.entries(head).map(async ([k, v]) =>
      createDoc<MacroAsyncDocEntry>(
        { info: fileInfo(k, base), _content: body[k] as Content },
        (typeof v === 'function' ? await v() : v) as PageHead,
        schema,
        readStaticParams,
      ),
    ),
  );
}

/** the params of pages come from the meta files of their folders, as the loader reads them */
function metaParams(metas: MacroMetaEntry[]): ReadStaticParams {
  const lists = new Map<string, Params[] | undefined>();
  for (const { info, staticParams } of metas as (MacroMetaEntry & MetaData)[])
    lists.set(info.path.replace(/\.[^./]+$/, ''), staticParams);
  return (meta) => lists.get(meta);
}

function toFumadocsSource<Page extends DocMethods & PageData, Meta extends MetaMethods & MetaData>(
  pages: Page[],
  metas: Meta[],
  options?: ToFumadocsSourceOptions,
): StaticSource<{
  pageData: Page;
  metaData: Meta;
}> {
  const files: VirtualFile<{
    pageData: Page;
    metaData: Meta;
  }>[] = [];

  for (const entry of pages) {
    files.push({
      type: 'page',
      path: entry.info.path,
      absolutePath: entry.info.fullPath,
      data: entry,
      dataAt: (params, custom) =>
        custom
          ? createDocAt(entry, { ...params, ...custom.props }, custom.data)
          : (instanceAt<Page>(entry, params) ?? notListed(entry.info, params)),
    });
  }

  for (const entry of metas) {
    files.push({
      type: 'meta',
      path: entry.info.path,
      absolutePath: entry.info.fullPath,
      data: entry,
      dataAt: instancesOf.has(entry)
        ? (params) => instanceAt<Meta>(entry, params) ?? notListed(entry.info, params)
        : undefined,
    });
  }

  return { files, baseDir: options?.baseDir };
}

function accessor<Entry extends { info: { path: string } }>(entries: Entry[]) {
  return {
    entries,
    get(path: string): Entry | undefined {
      path = normalizePath(path);
      return entries.find((entry) => entry.info.path === path);
    },
  };
}

function docsCollection<Doc extends DocMethods & PageData>(
  docs: Doc[],
  meta: MacroMetaEntry[],
  files: GlobEntries,
) {
  const getDoc = accessor(docs);
  const getMeta = accessor(meta);

  return {
    docs,
    meta,
    client: browser.docs({ entries: files }).client,
    getPage(path: string, params?: Params): Doc | undefined {
      const entry = getDoc.get(path);
      return entry && params ? instanceAt(entry, params) : entry;
    },
    getMeta: getMeta.get,
    toFumadocsSource(options?: ToFumadocsSourceOptions) {
      return toFumadocsSource(docs, meta as (MacroMetaEntry & MetaData)[], options);
    },
  };
}

export async function doc({ base, ...args }: BaseArgs & DocArgs): Promise<MacroDocCollection> {
  const entries = await createDocs(base, args);

  return {
    ...accessor(entries),
    client: browser.doc(args).client,
    toFumadocsSource(options) {
      return toFumadocsSource(entries as (MacroDocEntry & PageData)[], [], options);
    },
  };
}

export async function docAsync({
  base,
  ...args
}: BaseArgs & DocAsyncArgs): Promise<MacroAsyncDocCollection> {
  const entries = await createAsyncDocs(base, args);

  return {
    ...accessor(entries),
    client: browser.doc({ entries: args.body }).client,
    toFumadocsSource(options) {
      return toFumadocsSource(entries as (MacroAsyncDocEntry & PageData)[], [], options);
    },
  };
}

export async function meta({ base, ...args }: BaseArgs & MetaArgs): Promise<MacroMetaCollection> {
  return accessor((await createMetas(base, args)).metas);
}

export async function docs({
  base,
  docs,
  meta,
}: BaseArgs & { docs: DocArgs; meta: MetaArgs }): Promise<MacroDocsCollection> {
  const { metas, readStaticParams, runForPages } = await createMetas(base, meta);
  const docEntries = await createDocs(base, docs, readStaticParams);
  await runForPages(docEntries);

  return docsCollection(docEntries as MacroDocEntry<PageData>[], metas, docs.entries);
}

export async function docsAsync({
  base,
  docs,
  meta,
}: BaseArgs & { docs: DocAsyncArgs; meta: MetaArgs }): Promise<MacroAsyncDocsCollection> {
  const { metas, readStaticParams, runForPages } = await createMetas(base, meta);
  const docEntries = await createAsyncDocs(base, docs, readStaticParams);
  await runForPages(docEntries);

  return docsCollection(docEntries as MacroAsyncDocEntry<PageData>[], metas, docs.body);
}

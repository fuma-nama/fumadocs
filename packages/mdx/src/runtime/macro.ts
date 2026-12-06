import {
  getStaticParams,
  type MetaData,
  type PageData,
  type Params,
  type Source,
  type VirtualFile,
} from 'fumadocs-core/source';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { StructuredData } from 'fumadocs-core/mdx-plugins/remark-structure';
import type { TOCItemType } from 'fumadocs-core/toc';
import type { MDXContent } from 'mdx/types';
import { createElement } from 'react';
import type { CompiledMDXProperties } from '@/loaders/mdx/build';
import type { CollectionSchema } from '@/macro';
import { bind, browserMethods, defineOutputs, merge, track } from '@/utils/page';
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
   */
  preload: () => Promise<void>;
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
   */
  body: MDXContent;
} & DocMethods &
  BrowserDocMethods &
  Frontmatter;

export type MacroMetaEntry<Data = unknown> = MetaMethods & Data;

export interface MacroDocCollection<Frontmatter = unknown, Extra = unknown> {
  entries: MacroDocEntry<Frontmatter, Extra>[];

  /**
   * get an entry by its file path (relative to collection directory)
   */
  get: (path: string) => MacroDocEntry<Frontmatter, Extra> | undefined;
  toFumadocsSource: (options?: ToFumadocsSourceOptions) => Source<{
    pageData: MacroDocEntry<Frontmatter, Extra>;
    metaData: MetaData;
  }>;
}

export interface MacroAsyncDocCollection<Frontmatter = unknown, Extra = unknown> {
  entries: MacroAsyncDocEntry<Frontmatter, Extra>[];

  /**
   * get an entry by its file path (relative to collection directory)
   */
  get: (path: string) => MacroAsyncDocEntry<Frontmatter, Extra> | undefined;
  toFumadocsSource: (options?: ToFumadocsSourceOptions) => Source<{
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
> {
  docs: MacroDocEntry<Frontmatter, Extra>[];
  meta: MacroMetaEntry<Meta>[];

  /** get a page by its file path, for a file of a dynamic path, its page at `params` */
  getPage: (path: string, params?: Params) => MacroDocEntry<Frontmatter, Extra> | undefined;
  getMeta: (path: string) => MacroMetaEntry<Meta> | undefined;

  toFumadocsSource: (options?: ToFumadocsSourceOptions) => Source<{
    pageData: MacroDocEntry<Frontmatter, Extra>;
    metaData: MacroMetaEntry<Meta>;
  }>;
}

export interface MacroAsyncDocsCollection<
  Frontmatter extends PageData = PageData,
  Meta extends MetaData = MetaData,
  Extra = unknown,
> {
  docs: MacroAsyncDocEntry<Frontmatter, Extra>[];
  meta: MacroMetaEntry<Meta>[];

  /** get a page by its file path, for a file of a dynamic path, its page at `params` */
  getPage: (path: string, params?: Params) => MacroAsyncDocEntry<Frontmatter, Extra> | undefined;
  getMeta: (path: string) => MacroMetaEntry<Meta> | undefined;

  toFumadocsSource: (options?: ToFumadocsSourceOptions) => Source<{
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

/**
 * Validate the data of a file with the schema of its collection, where the collection is imported. It is synchronous,
 * the pages of a dynamic file are read synchronously.
 */
function validate(
  schema: CollectionSchema | undefined,
  data: object,
  info: FileInfo,
  name: string,
): Record<string, unknown> {
  if (!schema) return data as Record<string, unknown>;
  const resolved =
    typeof schema === 'function' && !('~standard' in schema)
      ? schema({ path: info.fullPath })
      : (schema as StandardSchemaV1);
  const result = resolved['~standard'].validate(data);
  if (result instanceof Promise)
    throw new Error(
      `[MDX] the schema of ${info.fullPath} validates asynchronously, schemas of collections must be synchronous`,
    );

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

/** the frontmatter of the pages of a dynamic file with frontmatter in code, at their params */
const frontmatterAtOf = new WeakMap<object, (params: Params) => object>();

/** the `staticParams` of meta files by their paths without extension */
type ReadStaticParams = (meta: string) => Params[] | undefined;

/**
 * The entry of a page. A dynamic file with frontmatter in code that params fill has its frontmatter only at the params
 * of its pages, the loader reads no other.
 */
function createDoc<Doc>(
  file: DocFile,
  head: PageHead,
  schema: CollectionSchema | undefined,
  readStaticParams: ReadStaticParams,
): Doc {
  const {
    frontmatter: { _frontmatterCode: code, ...data },
    lastModified,
  } = head as PageHead & {
    frontmatter: { _frontmatterCode?: (props: Props) => Record<string, unknown> };
  };
  const at = (params: Params) => {
    const value = validate(schema, { ...data, ...code?.(params) }, file.info, 'frontmatter');
    return lastModified ? { ...value, lastModified } : value;
  };
  const staticParams = (data as PageData).staticParams;
  if (!code || !getStaticParams(file.info.path, { staticParams, readStaticParams }))
    return createDocAt(file, undefined, at({}));

  const entry = createDocAt<Doc & object>(
    file,
    undefined,
    lastModified ? { ...data, lastModified } : data,
  );
  frontmatterAtOf.set(entry, at);
  return entry;
}

const docAtCache = new WeakMap<object, Map<string, unknown>>();

/** the page of a dynamic file at some params, the same object for the same params */
function docAt<Doc extends DocMethods>(doc: Doc, params: Params): Doc {
  const key = JSON.stringify(params);
  let pages = docAtCache.get(doc);
  if (!pages) docAtCache.set(doc, (pages = new Map()));
  let page = pages.get(key) as Doc | undefined;
  if (!page) {
    const frontmatterAt = frontmatterAtOf.get(doc);
    page = createDocAt<Doc>(doc, params, frontmatterAt ? frontmatterAt(params) : doc);
    pages.set(key, page);
  }
  return page;
}

/** the data of compiled exports for props, see {@link defineOutputs} */
function toDocData(exports: CompiledMDXProperties, props?: Props): DocData {
  return defineOutputs(
    {
      body: bind(exports.default, props),
      _exports: exports as unknown as Record<string, unknown>,
    },
    exports,
    props,
  );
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

/** the data of the folders of a dynamic meta file in code, at their params */
const metaAtOf = new WeakMap<object, (params: Params) => object>();

function createMetas(base: string, { entries, schema }: MetaArgs): Promise<MacroMetaEntry[]> {
  return Promise.all(
    Object.entries(entries).map(async ([k, v]) => {
      const info = fileInfo(k, base);
      const { data, dataAt } = metaModule((typeof v === 'function' ? await v() : v) as MetaExports);
      if (!dataAt) return { info, ...validate(schema, data, info, 'data') };

      const entry = { info, ...data };
      metaAtOf.set(entry, (params) => ({
        info,
        ...validate(schema, { ...data, ...dataAt(params) }, info, 'data'),
      }));
      return entry;
    }),
  );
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
): Source<{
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
          : docAt(entry, params),
    });
  }

  for (const entry of metas) {
    files.push({
      type: 'meta',
      path: entry.info.path,
      absolutePath: entry.info.fullPath,
      data: entry,
      dataAt: metaAtOf.get(entry) as ((params: Params) => Meta) | undefined,
    });
  }

  return { files, baseDir: options?.baseDir };
}

function normalize(file: string): string {
  file = file.replaceAll('\\', '/');
  return file.startsWith('./') ? file.slice(2) : file;
}

function accessor<Entry extends { info: { path: string } }>(entries: Entry[]) {
  return {
    entries,
    get(path: string): Entry | undefined {
      path = normalize(path);
      return entries.find((entry) => entry.info.path === path);
    },
  };
}

function docsCollection<Doc extends DocMethods & PageData>(docs: Doc[], meta: MacroMetaEntry[]) {
  const getDoc = accessor(docs);
  const getMeta = accessor(meta);

  return {
    docs,
    meta,
    getPage(path: string, params?: Params): Doc | undefined {
      const entry = getDoc.get(path);
      return entry && params ? docAt(entry, params) : entry;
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
    toFumadocsSource(options) {
      return toFumadocsSource(entries as (MacroAsyncDocEntry & PageData)[], [], options);
    },
  };
}

export async function meta({ base, ...args }: BaseArgs & MetaArgs): Promise<MacroMetaCollection> {
  return accessor(await createMetas(base, args));
}

export async function docs({
  base,
  docs,
  meta,
}: BaseArgs & { docs: DocArgs; meta: MetaArgs }): Promise<MacroDocsCollection> {
  const metaEntries = await createMetas(base, meta);
  const docEntries = await createDocs(base, docs, metaParams(metaEntries));

  return docsCollection(docEntries as MacroDocEntry<PageData>[], metaEntries);
}

export async function docsAsync({
  base,
  docs,
  meta,
}: BaseArgs & { docs: DocAsyncArgs; meta: MetaArgs }): Promise<MacroAsyncDocsCollection> {
  const metaEntries = await createMetas(base, meta);
  const docEntries = await createAsyncDocs(base, docs, metaParams(metaEntries));

  return docsCollection(docEntries as MacroAsyncDocEntry<PageData>[], metaEntries);
}

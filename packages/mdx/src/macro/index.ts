import type { StandardJSONSchemaV1, StandardSchemaV1 } from '@standard-schema/spec';
import type { ProcessorOptions } from '@mdx-js/mdx';
import type { MetaData, PageData } from 'fumadocs-core/source';
import type { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import type { ExtractedReference, PostprocessOptions } from '@/loaders/mdx/remark-postprocess';

// referenced by the types of collections, re-exported so declaration emit in consumer projects can name them
export type { ExtractedReference } from '@/loaders/mdx/remark-postprocess';
export type {
  MacroAsyncDocCollection,
  MacroAsyncDocEntry,
  MacroAsyncDocsCollection,
  MacroDocCollection,
  MacroDocEntry,
  MacroDocsCollection,
  MacroMetaCollection,
  MacroMetaEntry,
} from '@/runtime/macro';
export type {
  MacroClientDoc,
  MacroClientDocCollection,
  MacroClientDocsCollection,
} from '@/runtime/macro.browser';
import type { SatteriOptionsInput } from '@/loaders/mdx/build-satteri';
import type {
  MacroAsyncDocCollection,
  MacroAsyncDocsCollection,
  MacroDocCollection,
  MacroDocsCollection,
  MacroMetaCollection,
} from '@/runtime/macro';

/** the file that a schema function validates */
export interface MacroSchemaContext {
  /** path of the file from the project root, like `content/docs/index.mdx` */
  path: string;
}

/** a schema, or a function of the file it validates that returns one, it runs where the collection is imported */
export type CollectionSchema<Schema extends StandardSchemaV1 = StandardSchemaV1> =
  | Schema
  | ((ctx: MacroSchemaContext) => Schema);

type DocMacroFlags = {
  schema: StandardSchemaV1;
  async: boolean;
  lastModified: boolean;
};

/** lazy entries have it before loading */
type LastModifiedData<LastModified extends boolean> = LastModified extends true
  ? { lastModified?: Date | undefined }
  : unknown;

type Extras = {
  extractedReferences?: ExtractedReference[];
};

export interface DocMacroOptions<T extends DocMacroFlags = DocMacroFlags> {
  /**
   * Patterns of content files (relative to `dir`).
   *
   * Must be statically analyzable (string literals).
   */
  files?: string[];

  /**
   * Load the content of a page when it is rendered, instead of loading every page up front.
   *
   * Must be statically analyzable (boolean literal).
   *
   * @defaultValue true
   */
  async?: T['async'];

  /**
   * The compiler for content files.
   */
  compiler?: 'mdx' | 'satteri';

  /**
   * By defining a collection-level MDX options, **the default options & plugins will be removed**.
   */
  mdxOptions?: ProcessorOptions | (() => Promise<ProcessorOptions>);

  /**
   * Sätteri compile options, used when `compiler` is `satteri`.
   */
  satteriOptions?: SatteriOptionsInput;

  postprocess?: Partial<PostprocessOptions>;

  schema?: CollectionSchema<T['schema']>;

  /** include last modified date in collection entries */
  lastModified?: T['lastModified'];
}

export interface MetaMacroOptions<Schema extends StandardSchemaV1 = StandardSchemaV1> {
  /**
   * Patterns of meta files (relative to `dir`).
   *
   * Must be statically analyzable (string literals).
   */
  files?: string[];

  schema?: CollectionSchema<Schema>;
}

export interface DefineDocsOptions<
  T extends DocMacroFlags = DocMacroFlags,
  MetaSchema extends StandardSchemaV1 = StandardSchemaV1,
> {
  /**
   * Directory of content files, relative to project root.
   *
   * Must be statically analyzable (string literal).
   *
   * @defaultValue 'content/docs'
   */
  dir?: string;

  docs?: DocMacroOptions<T>;
  meta?: MetaMacroOptions<MetaSchema>;
}

export interface DefineDocCollectionsOptions<
  T extends DocMacroFlags = DocMacroFlags,
> extends DocMacroOptions<T> {
  type: 'doc';
  /**
   * Directory of content files, relative to project root.
   *
   * Must be statically analyzable (string literal).
   */
  dir: string;
}

export interface DefineMetaCollectionsOptions<
  MetaSchema extends StandardSchemaV1 = StandardSchemaV1,
> extends MetaMacroOptions<MetaSchema> {
  type: 'meta';
  /**
   * Directory of meta files, relative to project root.
   *
   * Must be statically analyzable (string literal).
   */
  dir: string;
}

function macroError(): Error {
  return new Error(
    '[MDX] this macro was not compiled by the bundler plugin of `fumadocs-mdx`. Outside the bundler, like in a script or a test, run it with the Bun or Node loader of `fumadocs-mdx`: https://fumadocs.dev/docs/mdx/loader. In the bundler, set the `include` option on your bundler plugin, and make sure this module matches its patterns.',
  );
}

/**
 * Define a docs collection (doc + meta), compiled by the bundler plugin.
 *
 * Requires the `include` option on your bundler plugin.
 */
export function defineDocs<
  DocSchema extends StandardSchemaV1 = typeof pageSchema,
  MetaSchema extends StandardSchemaV1 = typeof metaSchema,
  const Async extends boolean = true,
  const LastModified extends boolean = false,
>(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- compiled away by the bundler plugin
  options?: DefineDocsOptions<
    {
      schema: DocSchema;
      async: Async;
      lastModified: LastModified;
    },
    MetaSchema
  >,
): StandardSchemaV1.InferOutput<DocSchema> extends PageData
  ? StandardSchemaV1.InferOutput<MetaSchema> extends MetaData
    ? Async extends true
      ? MacroAsyncDocsCollection<
          StandardSchemaV1.InferOutput<DocSchema> & LastModifiedData<LastModified>,
          StandardSchemaV1.InferOutput<MetaSchema>,
          Extras
        >
      : MacroDocsCollection<
          StandardSchemaV1.InferOutput<DocSchema> & LastModifiedData<LastModified>,
          StandardSchemaV1.InferOutput<MetaSchema>,
          Extras
        >
    : never
  : never {
  throw macroError();
}

export function defineCollections<MetaSchema extends StandardSchemaV1 = StandardSchemaV1>(
  options: DefineMetaCollectionsOptions<MetaSchema>,
): MacroMetaCollection<StandardJSONSchemaV1.InferOutput<MetaSchema>>;

export function defineCollections<
  DocSchema extends StandardSchemaV1 = StandardSchemaV1,
  const Async extends boolean = true,
  const LastModified extends boolean = false,
>(
  options: DefineDocCollectionsOptions<{
    schema: DocSchema;
    async: Async;
    lastModified: LastModified;
  }>,
): Async extends true
  ? MacroAsyncDocCollection<
      StandardJSONSchemaV1.InferOutput<DocSchema> & LastModifiedData<LastModified>,
      Extras
    >
  : MacroDocCollection<
      StandardJSONSchemaV1.InferOutput<DocSchema> & LastModifiedData<LastModified>,
      Extras
    >;

/**
 * Define a doc/meta collection, compiled by the bundler plugin.
 *
 * Requires the `include` option on your bundler plugin.
 */
export function defineCollections(): never {
  throw macroError();
}

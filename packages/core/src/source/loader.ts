import type * as PageTree from '@/page-tree/definitions';
import type { I18nConfig } from '@/i18n';
import {
  createContentStorageBuilder,
  type ContentStorage,
  type ContentStoragePageFile,
} from './storage/content';
import {
  createPageTreeBuilder,
  pathToName,
  type PageTreeOptions,
} from '@/source/page-tree/builder';
import { basename, dirname, extname, joinPath } from './path';
import { normalizeUrl } from '@/utils/url';
import { slugsPlugin, SlugsPluginOptions } from '@/source/plugins/slugs';
import { iconPlugin, type IconResolver } from '@/source/plugins/icon';
import {
  isStaticSource,
  type MetaData,
  type PageData,
  type Params,
  type StaticSource,
} from './source';
import { visit } from '@/page-tree/utils';
import type { PageTreeTransformer } from '@/source/page-tree/builder';
import type { SerializedPageTree } from './client';
import { FileSystem } from './storage/file-system';
import type { GenerateMeta, GeneratePage, GenerateStorage } from './types';

type ResolvedInput = StaticSource | Record<string, StaticSource>;

export interface LoaderConfig {
  page: Page;
  meta: Meta;
  i18n: I18nConfig | undefined;
}

export interface LoaderOptions<
  S extends ContentStorage = ContentStorage,
  I18n extends I18nConfig | undefined = I18nConfig | undefined,
> extends SlugsPluginOptions<S> {
  baseUrl: string;
  i18n?: I18n;
  url?: (slugs: string[], locale?: string) => string;

  /**
   * Additional options for page tree builder
   */
  pageTree?: Partial<PageTreeOptions<S>>;

  plugins?:
    | LoaderPluginOption[]
    | ((context: {
        typedPlugin: (plugin: LoaderPlugin<S>) => LoaderPlugin;
      }) => LoaderPluginOption[]);
  icon?: IconResolver;
}

export interface ResolvedLoaderConfig {
  input: ResolvedInput;
  url: (slugs: string[], locale?: string) => string;

  plugins: LoaderPlugin[];
  pageTree?: Partial<PageTreeOptions>;
  i18n?: I18nConfig | undefined;
}

interface SharedFileInfo {
  /**
   * Virtualized file path (relative to content directory)
   *
   * @example `docs/page.mdx`
   */
  path: string;

  /**
   * Absolute path of the file
   */
  absolutePath?: string;
}

export interface Page<
  Type extends string | undefined = string | undefined,
  Data extends PageData = PageData,
> extends SharedFileInfo {
  type: Type;
  slugs: string[];
  url: string;
  /** a page without `title` is named after its file, like in the page tree */
  data: Data & { title: string };
  /** for a page of a dynamic file, its params */
  params?: Params;

  locale?: string | undefined;
}

export interface GetPageOptions {
  /** if unspecified, the default language */
  language?: string;
  /**
   * The props you pass to the content of the page, its outputs (like the table of contents) render for them too. The
   * page is not cached.
   */
  props?: Record<string, unknown>;
}

export interface Meta<
  Type extends string | undefined = string | undefined,
  Data extends MetaData = MetaData,
> extends SharedFileInfo {
  type: Type;
  data: Data;
}

export interface LoaderOutput<Config extends LoaderConfig = LoaderConfig> {
  // infer types, `undefined` in runtime
  readonly $inferPage: Config['page'];
  readonly $inferMeta: Config['meta'];
  readonly $infer: Config;

  pageTree: Config['i18n'] extends I18nConfig ? Record<string, PageTree.Root> : PageTree.Root;

  getPageTree: (locale?: string) => PageTree.Root;
  /**
   * get referenced page from href, supported:
   *
   * - relative file paths, like `./my/page.mdx`.
   * - generated page pathname, like `/docs/my/page`.
   */
  getPageByHref: (
    href: string,
    options?: {
      language?: string;

      /**
       * resolve relative file paths in `href` from specified dirname, must be a virtual path.
       */
      dir?: string;
    },
  ) =>
    | {
        page: Config['page'];
        hash?: string;
      }
    | undefined;
  /**
   * resolve special hrefs in a page, including:
   *
   * - relative file paths, like `./my/page.mdx`.
   */
  // a method: its page parameter would make a typed loader unassignable to `LoaderOutput`
  resolveHref(href: string, parent: Config['page']): string;

  /**
   * @internal
   */
  _i18n?: I18nConfig;

  /**
   * Get a list of pages from specified language
   *
   * @param language - If unspecified, list pages from all languages.
   */
  getPages: (language?: string) => Config['page'][];

  /**
   * get each language and its pages, empty if i18n is not enabled.
   */
  getLanguages: () => {
    language: string;
    pages: Config['page'][];
  }[];

  /**
   * Get page with slugs, they can be URI encoded or decoded.
   *
   * @param options - the language, or the options. If unspecified, the default language will be used.
   */
  getPage: (
    slugs: string[] | undefined,
    options?: string | GetPageOptions,
  ) => Config['page'] | undefined;

  /**
   * Get page by its URL (pathname).
   *
   * @param language - If unspecified, look up every language.
   */
  getPageByUrl: (url: string, language?: string) => Config['page'] | undefined;

  getNodePage: (node: PageTree.Item, language?: string) => Config['page'] | undefined;

  getNodeMeta: (
    node: PageTree.Folder | PageTree.Root,
    language?: string,
  ) => Config['meta'] | undefined;

  /**
   * generate static params for Next.js SSG
   *
   * @param slug - customize parameter name for slugs
   * @param lang - customize parameter name for lang
   */
  generateParams: <TSlug extends string = 'slug', TLang extends string = 'lang'>(
    slug?: TSlug,
    lang?: TLang,
  ) => (Record<TSlug, string[]> & Record<TLang, string>)[];

  /**
   * serialize page tree for non-RSC environments, each page tree is serialized once
   */
  serializePageTree: (tree: PageTree.Root) => Promise<SerializedPageTree>;
}

/** Generated slugs are URI encoded but some routers pass them decoded. */
function slugsKey(slugs: string[]): string {
  return slugs
    .map((slug) => {
      if (slug.includes('%')) {
        try {
          slug = decodeURIComponent(slug);
        } catch {
          // A router may already have decoded a literal percent sign.
        }
      }

      // Keep literal slashes distinct from the separators between segments.
      return slug.replaceAll('%', '%25').replaceAll('/', '%2F');
    })
    .join('/');
}

interface LocaleIndex {
  /** slugs key -> page */
  pages: Map<string, Page>;
  /** encoded lookups for explicit slugs containing literal separators */
  slugAliases: Map<string, Page>;
  pathToPage: Map<string, Page>;
  pathToMeta: Map<string, Meta>;
  /** url -> the path of its page in the storage */
  urlToPath: Map<string, string>;
}

function createPageIndexer({ url }: ResolvedLoaderConfig) {
  /** locale (empty without i18n) -> index */
  const indexes = new Map<string, LocaleIndex>();
  const binders = new WeakMap<
    Page,
    { path: string; bind: NonNullable<ContentStoragePageFile['dataAt']> }
  >();

  return {
    scan(storage: ContentStorage, lang?: string) {
      const index: LocaleIndex = {
        pages: new Map(),
        slugAliases: new Map(),
        pathToPage: new Map(),
        pathToMeta: new Map(),
        urlToPath: new Map(),
      };
      indexes.set(lang ?? '', index);

      for (const [path, item] of storage.files) {
        if (item.format === 'meta') {
          index.pathToMeta.set(path, {
            type: item.type,
            path: item.path,
            absolutePath: item.absolutePath,
            data: item.data,
          });
          continue;
        }

        const page: Page = {
          type: item.type,
          path: item.path,
          absolutePath: item.absolutePath,
          url: url(item.slugs, lang),
          slugs: item.slugs,
          data: withTitle(item.data, path),
          params: item.params,
          locale: lang,
        };
        if (item.dataAt) binders.set(page, { path, bind: item.dataAt });
        index.pathToPage.set(path, page);
        // Explicit slugs may already include separators used in the route URL.
        index.pages.set(slugsKey(page.slugs.flatMap((slug) => slug.split('/'))), page);
        if (page.slugs.some((slug) => slug.includes('/'))) {
          index.slugAliases.set(slugsKey(page.slugs), page);
        }
        index.urlToPath.set(page.url, path);
      }
    },
    getPage(path: string, lang = '') {
      return indexes.get(lang)?.pathToPage.get(path);
    },
    getPageByUrl(url: string, lang = '') {
      const index = indexes.get(lang);
      const path = index?.urlToPath.get(url);
      return path ? index?.pathToPage.get(path) : undefined;
    },
    /** the path of a page in the storage, without locale and with its params filled */
    getPath(page: Page) {
      return indexes.get(page.locale ?? '')?.urlToPath.get(page.url);
    },
    getMeta(path: string, lang = '') {
      return indexes.get(lang)?.pathToMeta.get(path);
    },
    getPageBySlugs(slugs: string[], lang = '') {
      const index = indexes.get(lang);
      if (!index) return;

      const key = slugsKey(slugs);
      const page = index.pages.get(key) ?? index.slugAliases.get(key);
      if (page || !slugs.some((slug) => slug.includes('/'))) return page;
      const splitKey = slugsKey(slugs.flatMap((slug) => slug.split('/')));
      return index.pages.get(splitKey) ?? index.slugAliases.get(splitKey);
    },
    /** the page with props passed to its content, not cached */
    withProps(page: Page, props: Record<string, unknown>): Page {
      const binder = binders.get(page);
      if (!binder) return page;
      const { path, bind } = binder;
      return {
        ...page,
        data: withTitle(bind(page.params ?? {}, { props, data: page.data }), path),
      };
    },
    /** do not filter by language if `lang` is not specified */
    getPages(lang?: string) {
      const out: Page[] = [];
      for (const [key, index] of indexes) {
        if (lang !== undefined && key !== lang) continue;
        for (const page of index.pages.values()) out.push(page);
      }

      return out;
    },
  };
}

function withTitle<Data extends PageData>(data: Data, path: string): Data & { title: string } {
  if (data.title !== undefined) return data as Data & { title: string };
  return { ...data, title: pathToName(basename(path, extname(path))) };
}

/* @__NO_SIDE_EFFECTS__ */
export function createGetUrl(baseUrl: string, i18n?: I18nConfig): ResolvedLoaderConfig['url'] {
  const hideLocale = i18n?.hideLocale ?? 'never';
  let base = '';
  for (const seg of baseUrl.split('/')) if (seg.length > 0) base += `/${seg}`;

  return (slugs, locale) => {
    const showLocale =
      hideLocale === 'never' ||
      (hideLocale === 'default-locale' && locale !== i18n?.defaultLanguage);
    let url = locale && showLocale ? `/${locale}${base}` : base;
    for (const slug of slugs) if (slug.length > 0) url += `/${slug}`;

    return url || '/';
  };
}

/** content loader API for static content sources */
export function loader<I extends ResolvedInput, I18n extends I18nConfig | undefined = undefined>(
  source: I,
  options: LoaderOptions<NoInfer<GenerateStorage<I>>, I18n>,
): LoaderOutput<{
  meta: GenerateMeta<I>;
  page: GeneratePage<I>;
  i18n: I18n;
}>;

/** content loader API for static content sources */
export function loader<I extends ResolvedInput, I18n extends I18nConfig | undefined = undefined>(
  options: LoaderOptions<NoInfer<GenerateStorage<I>>, I18n> & {
    source: I;
  },
): LoaderOutput<{
  meta: GenerateMeta<I>;
  page: GeneratePage<I>;
  i18n: I18n;
}>;

// lets bundlers drop an unused `loader()`, like the one a page imports alongside its collections
/* @__NO_SIDE_EFFECTS__ */
export function loader<I extends ResolvedInput, I18n extends I18nConfig | undefined = undefined>(
  ...args:
    | [
        LoaderOptions & {
          source: I;
        },
      ]
    | [I, LoaderOptions]
): LoaderOutput<{
  meta: GenerateMeta<I>;
  page: GeneratePage<I>;
  i18n: I18n;
}> {
  const loaderConfig =
    args.length === 2 ? resolveConfig(args[0], args[1]) : resolveConfig(args[0].source, args[0]);
  const { i18n } = loaderConfig;
  const storage = i18n
    ? createContentStorageBuilder(loaderConfig).i18n()
    : createContentStorageBuilder(loaderConfig).single();
  const indexer = createPageIndexer(loaderConfig);

  if (storage instanceof FileSystem) {
    indexer.scan(storage);
  } else {
    for (const locale in storage) {
      indexer.scan(storage[locale], locale);
    }
  }

  let pageTrees: Record<string, PageTree.Root> | PageTree.Root | undefined;
  // non-RSC frameworks serialize the page tree in the loader of every page
  const serializedTrees = new WeakMap<PageTree.Root, SerializedPageTree>();
  function getPageTrees() {
    if (pageTrees) return pageTrees;
    const { plugins, url, pageTree: pageTreeConfig } = loaderConfig;
    const transformers: PageTreeTransformer[] = [];

    if (pageTreeConfig?.transformers) {
      transformers.push(...pageTreeConfig.transformers);
    }

    for (const plugin of plugins) {
      if (plugin.transformPageTree) transformers.push(plugin.transformPageTree);
    }

    const options: PageTreeOptions = {
      url,
      ...pageTreeConfig,
      transformers,
    };

    if (storage instanceof FileSystem) {
      return (pageTrees = createPageTreeBuilder(storage, options).root());
    }

    const out: Record<string, PageTree.Root> = {};
    for (const locale in storage) {
      out[locale] = createPageTreeBuilder(storage[locale], options, locale, storage).root();
    }
    return (pageTrees = out);
  }

  const out: LoaderOutput = {
    _i18n: i18n,
    get pageTree() {
      return getPageTrees() as never;
    },
    set pageTree(v) {
      pageTrees = v;
    },
    getPageByHref(href, { dir = '', language = i18n?.defaultLanguage } = {}) {
      const [beforeHash, hash] = href.split('#', 2);
      const [value] = beforeHash.split('?', 1);
      let target;

      if (value.startsWith('./') || value.startsWith('../')) {
        let decoded = value;
        try {
          decoded = decodeURI(value);
        } catch {
          // keep malformed hrefs untouched so custom resolvers can still handle them
        }
        const path = joinPath(dir, decoded);

        target = indexer.getPage(path, language);
      } else {
        target = indexer.getPageByUrl(value, language);
      }

      if (target)
        return {
          page: target,
          hash,
        };
    },
    resolveHref(href, parent) {
      const path = indexer.getPath(parent);
      if (path && (href.startsWith('./') || href.startsWith('../'))) {
        const target = this.getPageByHref(href, { dir: dirname(path), language: parent.locale });

        if (target) return href.replace(/^[^?#]*/, () => target.page.url);
      }

      return href;
    },
    getPages(language) {
      return indexer.getPages(language);
    },
    getLanguages() {
      const list: {
        language: string;
        pages: Page[];
      }[] = [];

      if (!i18n) return list;
      for (const language of i18n.languages) {
        list.push({
          language,
          pages: this.getPages(language),
        });
      }

      return list;
    },
    getPage(slugs = [], options) {
      const { language = i18n?.defaultLanguage, props } =
        typeof options === 'object' ? options : { language: options };
      const page = indexer.getPageBySlugs(slugs, language);
      return page && props ? indexer.withProps(page, props) : page;
    },
    getPageByUrl(url, language) {
      if (language !== undefined || !i18n) return indexer.getPageByUrl(url, language);

      for (const lang of i18n.languages) {
        const page = indexer.getPageByUrl(url, lang);
        if (page) return page;
      }
    },
    getNodeMeta(node, language = i18n?.defaultLanguage) {
      const ref = node.$ref;
      if (!ref?.meta) return;

      return indexer.getMeta(ref.meta, language);
    },
    getNodePage(node, language = i18n?.defaultLanguage) {
      const ref = node.$ref;
      if (!ref) return;

      return indexer.getPage(ref, language);
    },
    getPageTree(locale) {
      if (i18n) {
        const trees = getPageTrees() as Record<string, PageTree.Root>;
        if (locale && trees[locale]) return trees[locale];
        return trees[i18n.defaultLanguage];
      }

      return getPageTrees() as PageTree.Root;
    },
    // @ts-expect-error -- ignore this
    generateParams(slug = 'slug', lang = 'lang') {
      const params: Record<string, string | string[]>[] = [];
      if (!i18n) {
        for (const page of this.getPages()) params.push({ [slug]: page.slugs });
        return params;
      }

      for (const entry of this.getLanguages()) {
        for (const page of entry.pages) params.push({ [slug]: page.slugs, [lang]: entry.language });
      }
      return params;
    },
    async serializePageTree(tree) {
      let out = serializedTrees.get(tree);
      if (out) return out;
      const { renderToString } = await import('react-dom/server.edge');

      out = {
        $fumadocs_loader: 'page-tree',
        data: visit(tree, (node) => {
          node = { ...node };
          if ('icon' in node && node.icon) {
            node.icon = renderToString(node.icon);
          }
          if (node.name) {
            node.name = renderToString(node.name);
          }
          if ('children' in node) {
            node.children = [...node.children];
          }

          return node;
        }),
      };
      serializedTrees.set(tree, out);
      return out;
    },
  };

  if (isStaticSource(loaderConfig.input)) {
    loaderConfig.input.configureStatic?.({ loader: out });
  } else {
    for (const [k, v] of Object.entries(loaderConfig.input)) {
      v.configureStatic?.({ loader: out, source: k });
    }
  }

  return out as never;
}

function resolveConfig(
  input: ResolvedInput,
  { slugs, baseSlugs, icon, plugins = [], baseUrl, url, ...base }: LoaderOptions,
): ResolvedLoaderConfig {
  let config: ResolvedLoaderConfig = {
    ...base,
    url: url ? (...args) => normalizeUrl(url(...args)) : createGetUrl(baseUrl, base.i18n),
    input,
    plugins: buildPlugins([
      icon && iconPlugin(icon),
      ...(typeof plugins === 'function'
        ? plugins({
            typedPlugin: (plugin) => plugin as unknown as LoaderPlugin,
          })
        : plugins),
      slugsPlugin({ slugs, baseSlugs }),
    ]),
  };

  for (const plugin of config.plugins) {
    const result = plugin.config?.(config);
    if (result) config = result;
  }

  return config;
}

export interface LoaderPlugin<S extends ContentStorage = ContentStorage> {
  name?: string;

  /**
   * Change the order of plugin:
   * - `pre`: before normal plugins
   * - `post`: after normal plugins
   */
  enforce?: 'pre' | 'post';

  /**
   * receive & replace loader options
   */
  config?: (config: ResolvedLoaderConfig) => ResolvedLoaderConfig | void | undefined;

  /**
   * transform the storage after loading
   */
  transformStorage?: (context: { storage: S }) => void;

  /**
   * transform the generated page tree
   */
  transformPageTree?: PageTreeTransformer<S>;
}

export type LoaderPluginOption<S extends ContentStorage = ContentStorage> =
  | LoaderPlugin<S>
  | LoaderPluginOption<S>[]
  | undefined;

const priorityMap = {
  pre: 1,
  default: 0,
  post: -1,
};

function buildPlugins(plugins: LoaderPluginOption[], sort = true): LoaderPlugin[] {
  const flatten: LoaderPlugin[] = [];

  for (const plugin of plugins) {
    if (Array.isArray(plugin)) flatten.push(...buildPlugins(plugin, false));
    else if (plugin) flatten.push(plugin);
  }

  if (sort)
    return flatten.sort(
      (a, b) => priorityMap[b.enforce ?? 'default'] - priorityMap[a.enforce ?? 'default'],
    );
  return flatten;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- infer types
export type InferPageType<Utils extends LoaderOutput<any>> = Utils['$inferPage'];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- infer types
export type InferMetaType<Utils extends LoaderOutput<any>> = Utils['$inferMeta'];

import type { Plugin, PluginContext } from 'fumadocs-core/framework/plugin';
import type { LoaderConfig, Page } from 'fumadocs-core/source';
import type { MDXComponents } from 'mdx/types';
import { createElement, type ComponentProps } from 'react';
import type { AsyncDocCollectionEntry } from '@/runtime/server';
import type { DocData, DocMethods } from '@/runtime/types';

type Awaitable<T> = T | Promise<T>;

export interface MdxPluginOptions<P extends Page = Page> {
  /**
   * MDX components of the page body and its processed Markdown, or a function returning those of a page; relative links in
   * `a` resolve to the URLs of their pages
   */
  components?: MDXComponents | ((page: P) => MDXComponents);
}

/** a page of a Fumadocs MDX collection, loaded on demand or eagerly with `async: false` */
type Entry = DocMethods & (DocData | Pick<AsyncDocCollectionEntry, 'load' | 'structuredData'>);

/**
 * Render the pages of Fumadocs MDX collections: their body, Markdown, table of contents, structured data and dates.
 */
export default function mdxPlugin<Config extends LoaderConfig = LoaderConfig>({
  components: componentsOption,
}: MdxPluginOptions<Config['page']> = {}): Plugin<Config> {
  async function getComponents(ctx: PluginContext<Config>, page: Config['page']) {
    const loader = await ctx.getLoader();
    const components =
      typeof componentsOption === 'function' ? componentsOption(page) : componentsOption;
    const Link = components?.a ?? 'a';
    return {
      ...components,
      a: (props: ComponentProps<'a'>) =>
        createElement(Link, { ...props, href: props.href && loader.resolveHref(props.href, page) }),
    };
  }

  /** the data of a page with its MDX components as page props, its outputs render with them */
  async function withComponents(ctx: PluginContext<Config>, page: Config['page']) {
    const props = { components: await getComponents(ctx, page) };
    const loader = await ctx.getLoader();
    return (loader.getPage(page.slugs, { language: page.locale, props }) ?? page).data;
  }

  return {
    name: 'mdx',
    async getPageBody(page) {
      if (!isEntry(page.data)) return;
      const { body } = await load(page.data);
      return {
        node: createElement(body, { components: await getComponents(this, page) }),
      };
    },
    async getPageText(page) {
      if (!isEntry(page.data)) return;
      const data = await withComponents(this, page);
      if (isEntry(data)) return data.getText('processed');
    },
    async getPageToc(page) {
      if (isEntry(page.data)) return (await load(page.data)).toc;
    },
    async getPageStructuredData(page) {
      if (!isEntry(page.data)) return;
      const data = await withComponents(this, page);
      if (!isEntry(data)) return;
      // async entries render it, with the components
      return typeof data.structuredData === 'function'
        ? data.structuredData()
        : data.structuredData;
    },
    getPageCreatedAt({ data }) {
      if (!isEntry(data) || !('date' in data)) return;
      if (data.date instanceof Date) return data.date;
      if (typeof data.date === 'string') return new Date(data.date);
    },
    // from the `last-modified` plugin
    async getPageLastModified(page) {
      if (!isEntry(page.data)) return;
      const data = await load(page.data);
      if ('lastModified' in data && data.lastModified instanceof Date) return data.lastModified;
    },
  };
}

function isEntry(data: object): data is Entry {
  return 'info' in data && typeof data.info === 'object' && ('_exports' in data || 'load' in data);
}

function load(entry: Entry): Awaitable<DocData> {
  return 'load' in entry ? entry.load() : entry;
}

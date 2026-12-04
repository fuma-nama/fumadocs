import type { Plugin } from 'fumadocs-core/framework/plugin';
import type { LoaderConfig, Page } from 'fumadocs-core/source';
import type { Components } from 'fumadocs-core/utils/hast-to-jsx';
import defaultMdxComponents, { createRelativeLink } from 'fumadocs-ui/mdx';
import { createLinearFileHandler } from './file';
import { isLinearPageData, loadPage, type LinearIntegration } from './source';

export interface LinearPluginOptions<P extends Page = Page> {
  /** the integration from `createLinear()`, the one your content source reads */
  linear: LinearIntegration;

  /** components to render Markdown with, or a function returning those of a page */
  components?: Partial<Components> | ((page: P) => Partial<Components>);
}

/**
 * Render the documents of a Linear content source, with their table of contents, search index, dates and the route of their files.
 */
export default function linearPlugin<Config extends LoaderConfig = LoaderConfig>({
  linear,
  components,
}: LinearPluginOptions<Config['page']>): Plugin<Config> {
  return {
    name: 'linear',
    routes({ createApi }) {
      createApi({
        path: linear.fileRoute,
        GET: createLinearFileHandler(linear, () => this.getLoader()),
      });
    },
    async getPageBody(page) {
      const loaded = loadPage(page.data, linear, this.withBase(linear.fileRoute));
      if (!loaded) return;
      const [loader, { render }] = await Promise.all([this.getLoader(), loaded]);
      const { body } = render({
        ...defaultMdxComponents,
        a: createRelativeLink(loader, page),
        // images of Linear have no size, which the image components of frameworks need
        img: 'img',
        ...(typeof components === 'function' ? components(page) : components),
      });
      return { node: body };
    },
    async getPageToc({ data }) {
      if (isLinearPageData(data, linear)) return (await data.load()).render().toc;
    },
    getPageText({ data }) {
      if (isLinearPageData(data, linear)) return data.linear.content;
    },
    getPageStructuredData({ data }) {
      if (isLinearPageData(data, linear)) return data.structuredData();
    },
    getPageCreatedAt({ data }) {
      if (isLinearPageData(data, linear)) return data.linear.createdAt;
    },
    getPageLastModified({ data }) {
      if (isLinearPageData(data, linear)) return data.linear.updatedAt;
    },
  };
}

import { applyMdxPreset } from '@/config/preset';
import type { DocCollectionItem } from '@/macro/eval';
import type { GlobalConfig } from '@/config/define';
import type { Core } from '@/core';
import { createProcessor, type ProcessorOptions } from '@mdx-js/mdx';
import { remarkInclude } from 'fumadocs-core/mdx-plugins/remark-include';
import { VFile } from 'vfile';
import type { Transformer } from 'unified';
import type { Nodes, Root, RootContent } from 'mdast';
import { type PostprocessOptions, remarkPostprocess } from './remark-postprocess';
import { walk } from './mdast-utils';
import type { BuildMDXOptions, ParseMDXOptions } from './build';

type Processor = ReturnType<typeof createProcessor>;

export interface FumadocsDataMap {
  /**
   * [Fumadocs MDX] raw frontmatter, you can modify it
   */
  frontmatter?: Record<string, unknown>;

  /**
   * [Fumadocs MDX] additional ESM exports to write
   */
  'mdx-export'?: { name: string; value: unknown }[];

  /** @internal the members that the frontmatter in code adds to `frontmatter` */
  _frontmatterCode?: string;
}

declare module 'vfile' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- extend data map
  interface DataMap extends FumadocsDataMap {}
}

export async function buildJSMDX(
  core: Core,
  collection: DocCollectionItem | undefined,
  {
    filePath,
    frontmatter,
    frontmatterCode,
    source,
    _compiler,
    isDevelopment,
    importsOnly = false,
  }: BuildMDXOptions,
) {
  const getProcessor = await processorOf(core, collection, isDevelopment, importsOnly);

  let vfile = new VFile({
    value: source,
    path: filePath,
    cwd: collection?.cwd,
    // the outputs of a page in a collection render for its props
    data: {
      frontmatter,
      _frontmatterCode: frontmatterCode,
      _compiler,
      unstable_runtimeOutputs: collection !== undefined,
    },
  });

  if (collection) {
    vfile = await core.transformVFile({ collection, filePath, source }, vfile);
  }
  const out = await getProcessor(filePath.endsWith('.mdx') ? 'mdx' : 'md').process(vfile);
  return { code: String(out.value), map: out.map };
}

/** Parse a page into mdast with the processor of its collection. */
export async function parseJSMDX(
  core: Core,
  collection: DocCollectionItem | undefined,
  { filePath, source, isDevelopment }: ParseMDXOptions,
): Promise<Root> {
  const getProcessor = await processorOf(core, collection, isDevelopment, false);
  return getProcessor(filePath.endsWith('.mdx') ? 'mdx' : 'md').parse(source);
}

/** the processors of a collection by format, cached */
async function processorOf(
  core: Core,
  collection: DocCollectionItem | undefined,
  isDevelopment: boolean,
  importsOnly: boolean,
) {
  const mdxOptions = await getMDXOptions(core.getConfig(), collection);
  // in the store of the config they are from, for the object of the collection: it is new when its module runs again
  const storeKey = `build-mdx:${collection?.name ?? 'global'}`;
  let store = core.cache.get(storeKey) as
    | { collection?: DocCollectionItem; processors: Map<string, Processor> }
    | undefined;
  if (!store || store.collection !== collection)
    core.cache.set(storeKey, (store = { collection, processors: new Map() }));
  const cache = store.processors;

  return function getProcessor(format: 'md' | 'mdx') {
    const key = `${format}:${importsOnly}`;
    let processor = cache.get(key);

    if (!processor) {
      const postprocessOptions: PostprocessOptions = {
        _format: format,
        ...collection?.postprocess,
      };

      processor = createProcessor({
        outputFormat: 'program',
        development: isDevelopment,
        ...mdxOptions,
        remarkPlugins: [
          [remarkInclude, { getProcessor }],
          ...(mdxOptions.remarkPlugins ?? []),
          importsOnly ? remarkImportsOnly : [remarkPostprocess, postprocessOptions],
        ],
        format,
      });

      cache.set(key, processor);
    }

    return processor;
  };
}

/**
 * Keep only the ESM, after the remark plugins that may add imports, so the other plugins have nothing to process.
 */
function remarkImportsOnly(): Transformer<Root, Root> {
  return (tree) => {
    const esm: RootContent[] = [];
    // ESM can be nested, e.g. from `<include>`
    walk<Nodes>(tree, (node) => {
      if (node.type !== 'mdxjsEsm') return;
      esm.push(node);
      return 'skip';
    });
    tree.children = esm;
  };
}

/** by the collection or the config they are from */
const mdxOptionsCache = new WeakMap<
  GlobalConfig | DocCollectionItem,
  ProcessorOptions | Promise<ProcessorOptions>
>();

function getMDXOptions(config: GlobalConfig, collection?: DocCollectionItem) {
  const owner = collection?.mdxOptions ? collection : config;
  let result = mdxOptionsCache.get(owner);
  if (result) return result;

  if (collection?.mdxOptions) {
    const optionsFn = collection.mdxOptions;
    result = typeof optionsFn === 'function' ? optionsFn() : optionsFn;
  } else {
    result = (async () => {
      const optionsFn = config.mdxOptions;
      const options = typeof optionsFn === 'function' ? await optionsFn() : optionsFn;

      return applyMdxPreset(options)();
    })();
  }

  mdxOptionsCache.set(owner, result);
  return result;
}

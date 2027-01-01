import { pathToFileURL } from 'node:url';
import type { Core } from '@/core';
import type { DocCollectionItem } from '@/macro/eval';
import type { GlobalConfig } from '@/config/define';
import type { BuildMDXOptions, ParseMDXOptions } from '@/loaders/mdx/build';
import type { PostprocessOptions } from '@/loaders/mdx/remark-postprocess';
import type { MdxCompileOptions, Data, MdastPluginInput, MdastPluginDefinition } from 'satteri';
import type { SatteriPresetOptions } from '@fumadocs/satteri/preset';
import { frontmatterValue } from '@/loaders/mdx/code';
import { listCode } from '../../../../shared/code-output';
import { linkReferences } from '../../../../shared/link-references';
import { showConditions } from '../../../../shared/show';
import type { ExtraPluginHooks } from '@fumadocs/satteri/compile';
import type { Root } from 'mdast';

export async function buildSatteriMDX(
  core: Core,
  collection: DocCollectionItem | undefined,
  { filePath, frontmatter, frontmatterCode, source, _compiler, isDevelopment }: BuildMDXOptions,
): Promise<{ code: string }> {
  const satteriOptions = await getSatteriOptions(core.getConfig(), collection);
  const format = filePath.endsWith('.mdx') ? 'mdx' : 'md';
  const postprocess: PostprocessOptions = {
    _format: format,
    ...collection?.postprocess,
  };
  const [{ compileMdx }, { remarkLlms }, { remarkInclude }] = await Promise.all([
    import(/* turbopackOptional: true */ '@fumadocs/satteri/compile'),
    import(/* turbopackOptional: true */ '@fumadocs/satteri/remark-llms'),
    import(/* turbopackOptional: true */ '@fumadocs/satteri/remark-include'),
  ]);

  const data: Data = {
    frontmatter,
    _frontmatterCode: frontmatterCode,
    _compiler,
    _cwd: collection?.cwd,
    _valueToExport: collection?.postprocess?.valueToExport,
    unstable_runtimeOutputs: collection !== undefined,
  };

  const mdastPlugins: MdastPluginInput[] = [remarkInclude({ cwd: collection?.cwd })];
  if (satteriOptions.mdastPlugins) mdastPlugins.push(...satteriOptions.mdastPlugins);
  if (postprocess.includeProcessedMarkdown) {
    mdastPlugins.push(
      remarkLlms(
        typeof postprocess.includeProcessedMarkdown === 'object'
          ? postprocess.includeProcessedMarkdown
          : undefined,
      ),
    );
  }
  mdastPlugins.push(postprocessPlugin(postprocess));

  const result = await compileMdx({
    source,
    filePath,
    format,
    frontmatter,
    isDevelopment,
    options: {
      ...satteriOptions,
      fileURL: pathToFileURL(filePath),
      data,
      mdastPlugins,
    },
  });

  return { code: result.code };
}

/** Parse a page into mdast with the Sätteri features of its collection. */
export async function parseSatteriMDX(
  core: Core,
  collection: DocCollectionItem | undefined,
  { source }: ParseMDXOptions,
): Promise<Root> {
  const [{ features }, { mdxToMdast }] = await Promise.all([
    getSatteriOptions(core.getConfig(), collection),
    import(/* turbopackOptional: true */ 'satteri'),
  ]);
  return mdxToMdast(source, { features, position: true });
}

declare module 'satteri' {
  interface DataMap {
    /** the code of references, with the conditions of the branches of `<show>` around them */
    extractedReferences?: { code: string; when: string[] }[];
    /** the members that the frontmatter in code adds to `frontmatter` */
    _frontmatterCode?: string;
  }
}

function postprocessPlugin({
  extractLinkReferences = false,
}: PostprocessOptions): MdastPluginDefinition & ExtraPluginHooks {
  const references = extractLinkReferences ? linkReferences<string[]>() : undefined;
  return {
    name: 'remark-postprocess',
    ...(references && {
      definition(node) {
        references.definition(node);
      },
      link(node, ctx) {
        references.link(node, showConditions(node, ctx));
      },
      linkReference(node, ctx) {
        references.link(node, showConditions(node, ctx));
      },
    }),
    after(_root, ctx) {
      if (references)
        ctx.data.extractedReferences = references.resolve((href, when) => ({
          code: JSON.stringify({ href }),
          when,
        }));
    },
    collectExports({ data, addExport }) {
      if (data._frontmatterCode)
        addExport('frontmatter', frontmatterValue(data.frontmatter ?? {}, data._frontmatterCode));

      if (extractLinkReferences) {
        addExport('extractedReferences', listCode(data.extractedReferences!, false));
      }
    },
  };
}

/** by the collection or the config they are from */
const satteriOptionsCache = new WeakMap<
  GlobalConfig | DocCollectionItem,
  Promise<MdxCompileOptions>
>();

export type SatteriOptionsInput =
  | SatteriPresetOptions
  | (() => SatteriPresetOptions | Promise<SatteriPresetOptions>)
  | undefined;

async function resolvePresetOptions(input: SatteriOptionsInput): Promise<MdxCompileOptions> {
  const options = typeof input === 'function' ? await input() : input;
  const { applySatteriPreset } = await import(
    /* turbopackOptional: true */ '@fumadocs/satteri/preset'
  );
  return applySatteriPreset(options)('bundler');
}

function getSatteriOptions(
  config: GlobalConfig,
  collection?: DocCollectionItem,
): Promise<MdxCompileOptions> {
  const owner = collection?.satteriOptions ? collection : config;
  let result = satteriOptionsCache.get(owner);
  if (!result)
    satteriOptionsCache.set(owner, (result = resolvePresetOptions(owner.satteriOptions)));
  return result;
}

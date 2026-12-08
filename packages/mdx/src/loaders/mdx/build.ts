import type { StructuredData } from 'fumadocs-core/mdx-plugins/remark-structure';
import type { ExtractedReference } from './remark-postprocess';
import type { TOCItemType } from 'fumadocs-core/toc';
import type { FC } from 'react';
import type { MDXProps } from 'mdx/types';
import type { Core } from '@/core';
import type { DocCollectionItem } from '@/macro/eval';
import type { StructuredRecords } from '../../../../shared/structured-data';
import type { Root } from 'mdast';
import { headingTitle } from './mdast-utils';

export interface BuildMDXOptions {
  /**
   * Specify a file path for source
   */
  filePath: string;
  source: string;
  frontmatter?: Record<string, unknown>;
  /** the members that the frontmatter in code adds to `frontmatter` */
  frontmatterCode?: string;

  isDevelopment: boolean;
  /**
   * Only the imports of the output are read, like in the scan build of Vite RSC.
   */
  importsOnly?: boolean;
  _compiler?: CompilerOptions;
}

export type ParseMDXOptions = Pick<BuildMDXOptions, 'filePath' | 'source' | 'isDevelopment'>;

export interface CompilerOptions {
  addDependency: (file: string) => void;
}

/** the exports of a compiled page, its content and runtime outputs read the params of a page as props */
export interface CompiledMDXProperties<Frontmatter = Record<string, unknown>> {
  frontmatter: Frontmatter;
  structuredData: StructuredData | StructuredRecords;
  toc: TOCItemType[] | ((props: Record<string, unknown>) => TOCItemType[]);
  default: FC<MDXProps>;
  extractedReferences?:
    | ExtractedReference[]
    | ((props: Record<string, unknown>) => ExtractedReference[]);

  /**
   * Unless disabled with the `postprocess` option.
   *
   * A string, or for runtime output a component, render it with `renderToMarkdown` from `fumadocs-core/server`.
   */
  _markdown?: string | FC<MDXProps>;

  /** with the `lastModified` option of its collection */
  lastModified?: Date;
}

export async function buildMDX(
  core: Core,
  collection: DocCollectionItem | undefined,
  options: BuildMDXOptions,
): Promise<{ code: string; map?: unknown }> {
  if (compilerOf(core, collection) === 'satteri') {
    const { buildSatteriMDX } = await import('./build-satteri');
    return buildSatteriMDX(core, collection, options);
  }

  const { buildJSMDX } = await import('./build-default');
  return buildJSMDX(core, collection, options);
}

/** Parse a page into mdast with the parser of its compiler, with the syntax that `buildMDX()` reads. */
export async function parseMDX(
  core: Core,
  collection: DocCollectionItem | undefined,
  options: ParseMDXOptions,
): Promise<Root> {
  if (compilerOf(core, collection) === 'satteri') {
    const { parseSatteriMDX } = await import('./build-satteri');
    return parseSatteriMDX(core, collection, options);
  }

  const { parseJSMDX } = await import('./build-default');
  return parseJSMDX(core, collection, options);
}

/** Title a page without a title in `frontmatter` by its first h1 like `buildMDX()`, without its Markdown plugins. */
export async function headingTitleMDX(
  core: Core,
  collection: DocCollectionItem | undefined,
  options: ParseMDXOptions,
  frontmatter: Record<string, unknown>,
): Promise<void> {
  if (compilerOf(core, collection) === 'satteri') {
    const { headingTitleSatteriMDX } = await import('./build-satteri');
    return headingTitleSatteriMDX(core, collection, options, frontmatter);
  }

  const { parseJSMDX } = await import('./build-default');
  headingTitle(await parseJSMDX(core, collection, options), frontmatter);
}

// files compiled without a collection (e.g. `page.mdx` routes) follow the global compiler
function compilerOf(core: Core, collection: DocCollectionItem | undefined) {
  return collection ? collection.compiler : core.getConfig().compiler;
}

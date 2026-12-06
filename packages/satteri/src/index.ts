import type { StructuredData } from 'fumadocs-core/mdx-plugins/remark-structure';
import type { TOCItemType } from 'fumadocs-core/toc';
import type { RehypeTocItemType } from './rehype-toc';
import type { Features, MdastNode } from 'satteri';
import type { HeadingHook } from '../../shared/heading-id';

export type { HeadingHook, HeadingHookContext } from '../../shared/heading-id';

/** host compiler hooks (e.g. a bundler loader), used for watch-mode dependency tracking */
export interface CompilerHooks {
  addDependency: (file: string) => void;
}

declare module 'satteri' {
  interface DataMap {
    /** `remark-structure` */
    structuredData?: StructuredData;
    /** `remark-heading` */
    toc?: TOCItemType[];
    /** read the syntax of plugins in headings before they get IDs, plugin factories register them */
    headingHooks?: HeadingHook<MdastNode>[];
    /** `rehype-toc` */
    rehypeToc?: RehypeTocItemType[];
    /** `remark-llms` */
    markdown?: string;
    /** `remark-image` */
    _imageImports?: string[];

    _cwd?: string;
    _compiler?: CompilerHooks;
    /** the parse features of the document, for content parsed by plugins */
    _features?: Features;
    _valueToExport?: string[];
    frontmatter?: Record<string, unknown>;
  }
}

export type BuildEnvironment = 'bundler' | 'runtime';

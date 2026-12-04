/** the key in `remarkPluginFrontmatter` holding the key of the page in `pageOutputs` of the runtime */
export const dataKey = '_fumadocs';

/** the query of the module of the frontmatter in code of an MDX file, TypeScript like the ESM of MDX */
export const frontmatterQuery = '?fumadocs-frontmatter&lang.ts';

/** the query of a meta module, like `meta.ts`, to find it in the module graph of Vite */
export const metaQuery = '?fumadocs-meta';

---
packages:
  'fumadocs-mdx': major
---

### Collections in the Macro API with runtime validation

- `fumadocs-mdx`: collections are defined only with the Macro API (`fumadocs-mdx/macro`). `source.config.ts` is optional and holds only global options.
- `fumadocs-mdx`: removed `defineDocs`, `defineCollections` and their types from `fumadocs-mdx/config`.
- `fumadocs-mdx`: removed workspaces, the generated `collections/server` and `collections/browser` entries, and the `index` option of the Next.js and Vite plugins.
- `fumadocs-mdx`: removed `fumadocs-mdx/runtime/server`, `fumadocs-mdx/runtime/browser` and `fumadocs-mdx/runtime/types`.
- `fumadocs-mdx`: removed the `last-modified`, `json-schema` and `index-file` plugins, and the `doc.frontmatter` and `meta.transform` plugin hooks.
- `fumadocs-mdx`: removed the `fumadocs-mdx` command, `postInstall()`, and the `emit` and `configureServer` plugin hooks.
- `fumadocs-mdx`: added the `lastModified` option of doc collections, which reads the last Git commit date of each file.
- `fumadocs-mdx`: schemas validate where the collection is imported, and their defaults and transforms apply to frontmatter in code and meta files in code.
- `fumadocs-mdx`: the context of a schema function no longer has `source`.
- `fumadocs-mdx`: `getPage(path, params)` returns `undefined` at params that the file doesn't list.
- `fumadocs-mdx`: frontmatter in code and meta files in code run as modules of your app, not at build time.

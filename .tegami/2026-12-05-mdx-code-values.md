---
packages:
  'fumadocs-mdx': major
  'fumadocs-core': minor
  '@fumadocs/satteri': patch
  '@fumadocs/astro': patch
  '@fumadocs/local-md': patch
  'create-fumadocs-app': patch
---

### Icons and other values in frontmatter code

- `fumadocs-mdx`: frontmatter in code and meta files in code are part of the compiled page, so they can hold any value, like `icon: <RocketIcon />`.
- `fumadocs-mdx`: the schema only validates pages with frontmatter in code and meta files in code, so its transforms and defaults don't apply to them.
- `fumadocs-mdx`: meta files in code can be `meta.tsx` or `meta.jsx`.
- `fumadocs-core`: refactored `icon` of `pageSchema`, `metaSchema`, `PageData` and `MetaData` to accept a React element as well as an icon name.
- `@fumadocs/satteri`: `collectExports()` of plugins can replace the `frontmatter` export.
- `@fumadocs/astro`: frontmatter in code imports the components that it uses as JSX tags.
- Templates set page icons in frontmatter code, without `lucideIconsPlugin()`.

### Removed dynamic mode

- `fumadocs-mdx`: removed the `dynamic` option of collections, the `.source/dynamic.ts` entry and `fumadocs-mdx/runtime/dynamic`. Use [local-md](https://fumadocs.dev/docs/integrations/content/local-md) for content compiled at runtime.
- `fumadocs-mdx`: removed `fumadocs-mdx/node/loader`.
- `fumadocs-mdx`: removed the deprecated `frontmatterSchema` and `metaSchema` of `fumadocs-mdx/config`: import `pageSchema` and `metaSchema` from `fumadocs-core/source/schema`.
- `fumadocs-mdx`: removed the deprecated `components` option of `getText('processed')`: pass components as page props with the `props` option of `getPage()`.
- `fumadocs-mdx`: `mdxOptions` and `satteriOptions` functions no longer receive the build environment.

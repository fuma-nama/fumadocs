---
packages:
  '@fumadocs/mdx-remote': major
  'fumadocs-typescript': major
  '@fumadocs/astro': minor
  'fumadocs-docgen': major
  '@fumadocs/content-collections': major
  '@fumadocs/notion': minor
---

### Removed deprecated APIs

- MDX Remote: replaced `imageDir` with `remarkImageOptions.publicDir`.
- MDX Remote: replaced `skipRender`, `compileMDX()` and `executeMdx()` with the compiler of `createCompiler()`.
- TypeScript: replaced the `shiki` option with `highlighter`.
- Astro: replaced the `components` option of `getText()` with page props from `getPage(slugs, { props })`.
- Docgen: replaced `remarkInstall` and `remarkShow` with `remarkNpm` and `<show when>` of Fumadocs Core.
- Content Collections: replaced `generateStructuredData` with `remarkStructureOptions`.
- Content Collections: `frontmatterSchema` and `metaSchema` support `staticParams`, and require `fumadocs-core` 16.18.3 or later.
- Notion: removed `@fumadocs/notion/client`, as `NotionRenderer` hydrates its client components.

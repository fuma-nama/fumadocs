---
packages:
  'fumadocs-mdx': major
  'fumadocs-core': minor
  '@fumadocs/astro': minor
  '@fumadocs/cli': minor
  'create-fumadocs-app': patch
---

### Async collections and processed Markdown by default

- `fumadocs-mdx`: doc collections are async by default. Their content loads when a page renders: read `body` and `toc` from `await page.data.load()`. Set `async: false` to load every page upfront.
- `fumadocs-mdx`: async collections have `lastModified` on `page.data`, without `load()`.
- `fumadocs-mdx`: `includeProcessedMarkdown` is on by default, so `getText('processed')` works without config.
- `fumadocs-mdx`: removed `includeMDAST` and `getMDAST()`.
- `@fumadocs/astro`: refactored `includeProcessedMarkdown` to default to `true`.
- `fumadocs-core`: deprecated `mdxAsPlaceholder` of `remarkLLMs` and `renderPlaceholder()`, use `output: 'function'` with `asMarkdown()`.
- `@fumadocs/cli`: treats collections as async unless `async: false`, reading the options of the collection `source` uses.
- `@fumadocs/cli`: no longer edits collection configs to enable processed Markdown. AI chat, `llms.txt`, MCP and EPUB refuse to install on a collection with `includeProcessedMarkdown: false`.
- Templates read page content with `load()`.

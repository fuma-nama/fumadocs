---
packages:
  'fumadocs-core': patch
  '@fumadocs/satteri': patch
---

### Search records and processed Markdown

- A plugin that rewrites a link URL or an element attribute no longer leaves broken text like `](url` in search records and processed Markdown.
- `<br />` keeps text apart in search records, like code spans in table cells.
- `@fumadocs/satteri/stringifier` exports `replaceSource()`, `embedSource()` and `replaceNode()`, to edit the Markdown of Sätteri plugins.

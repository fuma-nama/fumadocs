---
packages:
  'fumadocs-core': patch
---

### Filter Algolia search results by locale

`toDocuments()` now stores the locale of each page and `sync()` makes it filterable, so the `locale` option of the Algolia search client returns results in that language only. Run the sync again to index the locales.

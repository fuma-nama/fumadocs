---
packages:
  'fumadocs-core': patch
---

### Search indexes of each locale

- Default search indexes scope their ID by locale, so `createFromSource()` no longer throws `A document with id "..." already exists` with `hideLocale: 'always'`, and the Algolia and Orama Cloud `toDocuments()` keep the pages of every locale.

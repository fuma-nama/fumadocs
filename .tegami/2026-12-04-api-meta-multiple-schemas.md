---
packages:
  'fumadocs-openapi': patch
  '@fumadocs/asyncapi': patch
---

### Merge `meta.json` of multiple schemas

- With `meta: true` and more than one schema, `generateFiles()` and the virtual sources wrote a `meta.json` per schema at the same path, so only one schema's pages were listed. They are now merged into one file.

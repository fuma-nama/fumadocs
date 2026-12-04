---
packages:
  'fumadocs-openapi': patch
  '@fumadocs/asyncapi': patch
  '@fumadocs/graphql': patch
---

### Merge `meta.json` of multiple schemas

- Schemas that share a folder now list all their pages in one `meta.json`, instead of only one schema's pages.

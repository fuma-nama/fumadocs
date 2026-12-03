---
packages:
  'fumadocs-openapi': patch
---

### Generate pages for path items that are a `$ref`

Generating a page per operation with the default names no longer throws for a path item that is a `$ref`, like `/pets: { $ref: './paths/pets.yaml' }` in a split document.

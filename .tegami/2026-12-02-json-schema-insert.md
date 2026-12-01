---
packages:
  'fumadocs-mdx': patch
---

### `$schema` insertion of the JSON Schema plugin

- With `insert: true`, the JSON Schema plugin only writes `$schema` into new JSON meta files, and leaves new `meta.ts`, `meta.js` and YAML meta files as they are.

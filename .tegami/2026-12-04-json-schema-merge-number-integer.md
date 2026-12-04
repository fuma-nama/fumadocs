---
packages:
  '@fumadocs/json-schema': patch
---

### Merge `number` and `integer` in `allOf`

- `mergeAllOf()` merges `{ type: 'number' }` and `{ type: 'integer' }` into `{ type: 'integer' }` instead of an impossible schema.

---
packages:
  '@fumadocs/json-schema': patch
---

### Print the types of a titled `type` array

- `stringify()` prints `{ title: 'Age', type: ['integer', 'null'] }` as `integer | null` instead of `Age`.

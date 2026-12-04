---
packages:
  '@fumadocs/json-schema': patch
---

### Print the types of a titled schema with a `type` array

`stringify()` printed the title of a schema like `{ title: 'Age', type: ['integer', 'null'] }` as its type. It now prints `integer | null`, and the title is still used with `alias: true`.

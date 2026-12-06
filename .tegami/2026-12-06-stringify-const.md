---
packages:
  '@fumadocs/json-schema': patch
---

### Print `const` values in type names

- Schemas with `const`, like `oneOf: [{ const: 'asc' }, { const: 'desc' }]`, print `"asc" | "desc"` instead of an empty type.

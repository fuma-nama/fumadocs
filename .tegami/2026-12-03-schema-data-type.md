---
packages:
  '@fumadocs/json-schema': patch
  'fumadocs-openapi': patch
  '@fumadocs/asyncapi': patch
  '@fumadocs/graphql': patch
---

### Type labels by type

- `SchemaData` of primitives keeps their JSON Schema type in `primitive`.
- Type labels of the Schema UI have a `data-type` attribute, like `string` or `object`, for styling them by type.

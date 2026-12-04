---
packages:
  '@fumadocs/json-schema': patch
---

### Sample a primitive `$ref` wrapped in `allOf`

A schema like `{ allOf: [{ $ref: '#/components/schemas/Timestamp' }] }`, where the referenced schema is a string or a number, was sampled as `null`. It now samples as the referenced type.

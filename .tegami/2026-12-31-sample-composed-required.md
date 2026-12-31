---
packages:
  '@fumadocs/json-schema': patch
---

### Keep required properties of composed schemas in request examples

- Request body examples include properties that another member of `allOf`, `oneOf` or `anyOf` requires, like `allOf: [Base, { required: ['name'] }]`.

---
packages:
  'fumadocs-openapi': patch
---

### Send nested objects in parameters as JSON

- Objects inside array or object parameters are JSON like in Swagger UI, they were `[object Object]` in example requests and the playground.
- Unset members of a parameter are left out, they were sent as `undefined` or `null`.

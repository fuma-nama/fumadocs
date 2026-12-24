---
packages:
  'fumadocs-openapi': patch
---

### Fix special values in example requests

- Objects nested in array or object parameters are sent as JSON instead of `[object Object]`, in the playground too.
- Unset members of a parameter are left out instead of sent as `null` or `undefined`.
- cURL examples send form values with `;`, or that start with `<` or `"`, and text bodies that start with `@` as is.

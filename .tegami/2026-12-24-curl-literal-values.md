---
packages:
  'fumadocs-openapi': patch
---

### Send form and text values as is in cURL examples

- Form values use `--form-string`, so `;`, `<` and `"` are no longer special. Values that start with `@` still upload a file.
- Text bodies that start with `@` use `--data-raw`, cURL read a file for them.

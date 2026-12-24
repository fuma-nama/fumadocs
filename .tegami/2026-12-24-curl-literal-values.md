---
packages:
  'fumadocs-openapi': patch
---

### Send form and text values as is in cURL examples

- Form values with a `;`, or that start with `<` or `"`, use `--form-string`: cURL cut them short or read a file. Values that start with `@` still upload a file.
- Text bodies that start with `@` use `--data-raw`, cURL read a file for them.

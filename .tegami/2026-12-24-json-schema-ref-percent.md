---
packages:
  '@fumadocs/json-schema': patch
---

### Sample `$ref`s with a bare `%`

- Keep a `$ref` like `#/$defs/100%` as written instead of throwing a `URIError` while generating examples.

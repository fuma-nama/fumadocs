---
packages:
  '@fumadocs/json-schema': patch
---

### Print the type of schemas with untyped union members

- An object with `anyOf: [{ required: [...] }]` prints `object` instead of an empty type name.
- `Any | None` of Pydantic prints `unknown` instead of `null`.

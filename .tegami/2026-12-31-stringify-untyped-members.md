---
packages:
  '@fumadocs/json-schema': patch
---

### Print the type of schemas with untyped subschemas

- An object with `anyOf: [{ required: [...] }]` or `not: { required: [...] }` prints `object` instead of an empty or unknown type name.
- `Any | None` of Pydantic prints `unknown` instead of `null`.

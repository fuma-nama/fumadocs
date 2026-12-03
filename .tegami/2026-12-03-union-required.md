---
packages:
  '@fumadocs/json-schema': patch
---

### Keep the parent's `required` in `oneOf`/`anyOf` variants

A `oneOf`/`anyOf` variant in the Schema UI takes the properties of its parent schema, and now its `required` list as well, so a required parent property is no longer shown as optional in each variant.

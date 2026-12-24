---
packages:
  '@fumadocs/json-schema': patch
---

### Sample `allOf` values with every member

- Numbers, strings and arrays in `allOf` are sampled from all members, a member that only adds a description no longer resets the sample to its default.

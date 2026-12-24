---
packages:
  '@fumadocs/json-schema': patch
---

### Sample `allOf` values with every member

- In `allOf`, a member that only adds a description or a bound no longer resets the sample of numbers, strings and arrays to its default, like `0` for an integer with `minimum: 5`.

---
packages:
  '@fumadocs/json-schema': patch
---

### Sample `allOf` values with every member

- A member of `allOf` that only adds a description or a bound no longer resets the sample of numbers, strings and arrays.

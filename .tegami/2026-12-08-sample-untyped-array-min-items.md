---
packages:
  '@fumadocs/json-schema': patch
---

### Honor `minItems` in array samples without an item schema

- Example arrays without an item schema contain the minimum number of values.
- Items after the `prefixItems` of a tuple follow its `items` schema.

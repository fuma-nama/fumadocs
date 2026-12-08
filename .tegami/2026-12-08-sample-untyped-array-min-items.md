---
packages:
  '@fumadocs/json-schema': patch
---

### Honor minItems in array samples without an item schema

Example arrays now contain the requested minimum number of values even when their item type is unrestricted.

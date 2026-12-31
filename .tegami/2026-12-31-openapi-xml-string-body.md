---
packages:
  'fumadocs-openapi': patch
---

### Fix XML string bodies in the playground

- An XML request body given as a string is no longer split into one element per character.

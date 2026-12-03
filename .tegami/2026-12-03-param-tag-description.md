---
packages:
  'fumadocs-typescript': patch
---

### Parse `@param` tags without a hyphen

The name of a `@param` tag ends at the first whitespace, so `@param value The new value` and descriptions with a `-` in them keep their name and description.

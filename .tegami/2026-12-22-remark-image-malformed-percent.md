---
packages:
  'fumadocs-core': patch
---

### Handle malformed percent encoding in remark image URLs

- Skip decoding image URLs with malformed percent encoding instead of crashing.

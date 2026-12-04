---
packages:
  'fumadocs-epub': patch
---

### Keep images with percent-encoded paths

- `![](my%20image.png)` now resolves to `my image.png` instead of being dropped from the book.

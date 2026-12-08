---
packages:
  fumadocs-core: patch
---

### Keep encoded slashes inside their own slug segments

The page loader now distinguishes a custom slug containing an encoded slash from a nested page at a similar URL.

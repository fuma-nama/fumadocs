---
packages:
  'fumadocs-core': patch
---

### Fix `findNeighbour` leaking across separate root folders

- Previous/next links no longer cross into separate root folders (including those in `fallback`) when `separateRoot` is enabled (default).

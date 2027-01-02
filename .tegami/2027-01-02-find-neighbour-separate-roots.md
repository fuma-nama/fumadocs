---
packages:
  'fumadocs-core': patch
---

### Fix `findNeighbour` leaking across separate root folders

- When `separateRoot` is enabled (the default), `findNeighbour` now skips nested `root` folders while flattening an outer root (including `fallback`), keeping previous/next navigation symmetric within each root section.

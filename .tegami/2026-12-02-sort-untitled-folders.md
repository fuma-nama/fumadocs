---
packages:
  'fumadocs-core': patch
---

### Sort folders without a title by name

- With `pageTree.sort.by: 'name'`, a folder without a `meta.json` title or an index page title is sorted by the name it is shown with, not by its path.

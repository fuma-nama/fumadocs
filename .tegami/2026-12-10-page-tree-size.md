---
packages:
  'fumadocs-core': patch
---

### Smaller page trees

- Page tree nodes have no unset keys, so pages send a smaller tree to the client on Next.js.
- `serializePageTree()` returns the tree as a string, which is faster to prerender. Pass it to `deserializePageTree()` or `useFumadocsLoader()` as before.

---
packages:
  'fumadocs-core': patch
---

### Faster prerendering with serialized page trees

- Refactored: `serializePageTree()` returns the tree as a string, about 8% less prerender time on an 800-page TanStack Start site.
- Pass the result to `deserializePageTree()` or `useFumadocsLoader()` as before.

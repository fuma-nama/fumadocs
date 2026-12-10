---
packages:
  'fumadocs-core': minor
---

### Smaller page trees

- Pages send a smaller page tree to the client on Next.js.
- Refactored `serializePageTree()` to return the tree as a string, which is faster to prerender. Pass it to `deserializePageTree()` or `useFumadocsLoader()` as before.
- Serialized page trees keep a `description` that is a React element.

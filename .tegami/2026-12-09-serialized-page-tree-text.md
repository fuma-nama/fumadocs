---
packages:
  'fumadocs-core': patch
---

### Serialized page trees are text

- `serializePageTree()` returns the tree as text. A framework sends text as it is, instead of going through the tree node by node on every page it renders: prerendering an 800-page site with TanStack Start takes about 8% less time.
- `SerializedPageTree['data']` is a string now. Pass the serialized tree to `deserializePageTree()` or `useFumadocsLoader()` as before.

---
packages:
  'fumadocs-core': patch
---

### Tree-shakable `loader()`

- Bundlers can drop `loader()`, `llms()`, `createGetUrl()` and the built-in loader plugins from client bundles that don't use them.

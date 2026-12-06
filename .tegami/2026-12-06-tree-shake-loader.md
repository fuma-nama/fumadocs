---
packages:
  'fumadocs-core': patch
---

### Tree-shakable `loader()`

- `loader()`, `llms()`, `createGetUrl()` and the built-in loader plugins are marked side-effect free, so client bundles that import collections from `lib/source.ts` drop the unused loader.

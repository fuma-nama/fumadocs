---
packages:
  'fumadocs-ui': patch
  'fumadocs-docgen': patch
  'fumadocs-epub': patch
  'fumadocs-mdx': patch
  'fumadocs-python': patch
  'fumadocs-twoslash': patch
---

### Fewer dependencies

- Removed unused and type-only dependencies.
- `fumadocs-twoslash` takes `@types/hast` as an optional peer dependency, like `fumadocs-core`.

---
packages:
  'fumadocs-core': patch
  '@fumadocs/satteri': patch
---

### Keep `[!toc]` and `[toc]` out of heading IDs

- A heading like `## Changelog [!toc]` gets the ID `changelog` instead of `changelog-toc`, and its search heading is `Changelog`.

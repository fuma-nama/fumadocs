---
packages:
  'fumadocs-core': minor
---

### Optional page titles

- `pageSchema` accepts pages without a `title`, they are named after their file in the page tree and search.
- Extend the schema with `title: z.string()` to keep requiring it.

---
packages:
  fumadocs-core: patch
---

### Keep commas in Meilisearch tags

- `useMeilisearch()` filters by a tag containing a comma, like `Ops,EMEA`, instead of splitting it into two tags.

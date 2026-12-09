---
packages:
  fumadocs-core: patch
---

### Keep commas in search tags

- `useMeilisearch()`, `useStaticSearch()` and `useFlexsearchStatic()` filter by a tag containing a comma, like `Ops,EMEA`, instead of splitting it into two tags.

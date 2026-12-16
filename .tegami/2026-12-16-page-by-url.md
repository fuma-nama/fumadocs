---
packages:
  'fumadocs-core': patch
---

### Find pages by encoded URLs

- `getPageByUrl()` of `loader()` finds pages whose slugs are not encoded, like a `slug: 日本` in frontmatter or the pages of Notion.

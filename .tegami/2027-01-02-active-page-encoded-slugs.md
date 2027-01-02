---
packages:
  'fumadocs-core': patch
  'fumadocs-ui': patch
  '@fumadocs/radix-ui': patch
---

### Find the current page with spaces or non-ASCII slugs

- On TanStack Router, the sidebar, breadcrumb and previous/next links work on pages like `/docs/你好` or `/docs/hello%20world`.
- Pages with an unencoded slug, like `slug: 日本` in frontmatter, are highlighted in the sidebar.

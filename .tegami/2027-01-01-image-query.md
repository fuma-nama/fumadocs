---
packages:
  'fumadocs-core': patch
  '@fumadocs/satteri': patch
---

### Local images with queries and fragments

- Fix image sizing for URLs like `/logo.png?v=2` when `useImport` is disabled.
- Keep queries and fragments in image URLs served from a CDN.
- Ignore SVG files that can't be measured when their URL has a query or fragment too.

---
packages:
  'fumadocs-openapi': patch
  '@fumadocs/asyncapi': patch
  '@fumadocs/graphql': patch
  '@fumadocs/openapi-standalone': patch
---

### Smaller API pages

- API pages ship about 7 KB less JavaScript (gzip): descriptions are parsed without bundling a Markdown serializer.

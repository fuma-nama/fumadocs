---
packages:
  'fumadocs-openapi': patch
---

### List parameters described with `content`

A parameter that has `content` instead of `schema`, like a JSON-encoded query parameter, is now listed under its parameter section with the schema of its media type, as the playground and the example requests already do.

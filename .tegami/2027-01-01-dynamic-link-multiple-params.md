---
packages:
  'fumadocs-core': patch
---

### Fix Dynamic Link with multiple params

- `<DynamicLink href="/[lang]/[version]/docs">` now fills every param instead of dropping the segments between them.
- Brackets in the query and hash that aren't params are kept, like `?filter[name]=x`.

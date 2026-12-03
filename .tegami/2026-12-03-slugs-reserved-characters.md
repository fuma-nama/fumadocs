---
packages:
  'fumadocs-core': patch
---

### Encode `#` and `?` in slugs

- A page like `c#.mdx` gets the URL `/docs/c%23` instead of one the browser cuts at the `#`.

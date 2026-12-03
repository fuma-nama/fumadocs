---
packages:
  'fumadocs-core': patch
---

### Encode `#` and `?` in slugs

- A page like `c#-basics.mdx` gets the URL `/docs/c%23-basics` instead of one the browser cuts at the `#`.

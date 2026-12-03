---
packages:
  'fumadocs-core': patch
---

### Encode `#` and `?` in slugs

Slugs generated from file names now encode `#` and `?`, so a page like `c#-basics.mdx` gets the URL `/docs/c%23-basics` instead of one the browser cuts at the `#`. `getPage()` finds it by the encoded and the decoded slugs.

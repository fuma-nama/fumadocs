---
packages:
  'fumadocs-core': patch
---

### Fix Markdown section URLs

- Serve `llms.txt` and `llms-full.txt` files when routers decode section paths containing `#` or `?`.

---
packages:
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
---

### Sidebar on small screens

- Docs pages on small screens do less work while they load: the sidebar drawer renders once it opens, and the hidden sidebar no longer scrolls to the active page.

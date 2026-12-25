---
packages:
  fumadocs-ui: patch
---

### No more layout shift before the table of contents loads

- The space for the table of contents is now reserved as soon as the page starts rendering, so the article no longer jumps sideways on slow connections.

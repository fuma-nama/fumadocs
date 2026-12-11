---
packages:
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
---

### Sidebar on small screens

- The sidebar drawer renders only while it is open or closing, instead of mounting closed after hydration and playing its closing animation.
- The full sidebar no longer scrolls its active item into view while hydrating on small screens, where it is hidden.

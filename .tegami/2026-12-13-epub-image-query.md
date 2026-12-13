---
packages:
  'fumadocs-epub': patch
---

### Keep local images with a query or fragment in EPUB exports

- Local images referenced with a query string or fragment, like `/logo.png?v=2`, are embedded instead of dropped.

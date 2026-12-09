---
packages:
  'fumadocs-core': patch
---

### Smaller pages on Next.js

- Page tree nodes no longer have keys without a value (like `icon: undefined`). RSC frameworks send them to the client with every page: the HTML of a page is about 20% smaller on a 1,000-page site.

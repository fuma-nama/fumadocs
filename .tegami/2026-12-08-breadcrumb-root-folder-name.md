---
packages:
  'fumadocs-core': patch
---

### Name the root breadcrumb after its root folder

- With `includeRoot`, the root item of `getBreadcrumbItems()` and `useBreadcrumb()` uses the name of the root folder the page is in, instead of the name of the page tree passed in.

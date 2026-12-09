---
packages:
  fumadocs-core: patch
---

### Keep the whole hash of page links

- `getPageByHref()` returns the whole hash of links to custom heading IDs containing `#`, like `[#c#]`.

---
packages:
  'fumadocs-core': patch
---

### Keep inline code highlighted with `cache`

- With `rehypeCode`'s `inline` and `cache` options, inline code read from the cache keeps its `<code class="shiki">` wrapper, and it no longer shares a cache entry with a code block of the same code.

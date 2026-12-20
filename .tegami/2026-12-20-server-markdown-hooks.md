---
packages:
  'fumadocs-core': patch
---

### Avoid invalid hook warnings in `renderToMarkdown()`

- On non-RSC runtimes (such as Astro, TanStack Start, and React Router), `renderToMarkdown()` now probes function components inside `renderToStaticMarkup` so hook-using components do not emit React `Invalid hook call` warnings in development.

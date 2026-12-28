---
packages:
  'fumadocs-core': patch
---

### Keep the Next.js `basePath` with a `format` function

- `createI18nMiddleware` now adds `basePath` to the pathname returned by your `format` function. If the function adds `basePath` itself, remove that part.

---
packages:
  'fumadocs-core': patch
  '@fumadocs/satteri': patch
---

### Fix images with `%` in their URLs

- Keep the percent-encoding of external image URLs, like `https://img.shields.io/badge/coverage-100%25-green`.
- Support local images with a bare `%` in their paths, like `./100%.png`.
- Apply `onError` to invalid image URLs.
- Leave data URL images untouched in the Sätteri `remarkImage` plugin.

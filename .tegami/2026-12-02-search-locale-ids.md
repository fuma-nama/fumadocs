---
packages:
  'fumadocs-core': patch
---

### i18n search with `hideLocale: 'always'`

- `createFromSource()` indexes pages of different locales that share a URL, such as with `hideLocale: 'always'`, instead of throwing `A document with id "..." already exists`.

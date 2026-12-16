---
packages:
  'fumadocs-core': patch
---

### Prefer the closest language in the i18n middleware

- A browser requesting `zh-Hant-TW` now gets `zh-Hant` over `zh` when both are available.

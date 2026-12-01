---
packages:
  'fumadocs-core': patch
---

### Accept-Language prefixes with more than one subtag

- The i18n middleware matches language tags by any subtag prefix, so `zh-Hant-TW` picks `zh-Hant` and `sr-Latn` picks `sr-Latn-RS`.

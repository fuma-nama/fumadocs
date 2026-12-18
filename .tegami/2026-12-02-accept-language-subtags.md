---
packages:
  'fumadocs-core': patch
---

### More accurate language detection in the i18n middleware

- A browser requesting `zh-Hant-TW` now gets `zh-Hant` over `zh` when both are available.
- Requests without an `Accept-Language` header get the default language instead of the first one in `languages`.
- The order of languages in the header breaks ties, so `fr-CA, en` prefers `fr` over `en`.
- Language ranges with a malformed quality value, like `q=abc` or `q=2`, are skipped.
- `fumadocs-core/i18n/middleware` is about 60 KB smaller.

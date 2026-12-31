---
packages:
  '@fumadocs/notion': patch
  '@fumadocs/linear': patch
---

### Fix slugs generated from non-Latin titles

- Pages titled in languages such as Japanese, Korean, Hindi, Thai or Russian keep every letter in their URL: `ガイド` was `/カイト`, and pages named `バス` and `パス` had the same path. The URLs of these pages change unless they have a `Slug` in Notion.

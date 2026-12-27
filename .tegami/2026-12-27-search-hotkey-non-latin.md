---
packages:
  'fumadocs-ui': patch
  '@fumadocs/radix-ui': patch
---

### Open search with `Ctrl+K` on non-Latin keyboard layouts

- One-letter hot keys fall back to the physical key when the layout types a non-Latin character, such as Cyrillic or Greek.

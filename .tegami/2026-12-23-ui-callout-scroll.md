---
packages:
  'fumadocs-ui': patch
  '@fumadocs/radix-ui': patch
  'fumadocs-obsidian': patch
---

### Fix callout colors and the scroll position of Flux

- Callouts use the `--color-fd-info`, `--color-fd-warning` and other colors that you set in `@theme`.
- Pages in the Flux layout no longer open scrolled down on small screens.

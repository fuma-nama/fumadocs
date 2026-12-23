---
packages:
  'fumadocs-ui': patch
  '@fumadocs/radix-ui': patch
---

### Fix callout colors and the scroll position of Flux

- Callouts use `--color-fd-info` and their other colors when you set them in `@theme`.
- Pages in the Flux layout no longer open scrolled down on small screens.

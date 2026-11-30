---
packages:
  '@fumadocs/base-ui': patch
---

### Spacious layout scrolls the window

- The Spacious layout scrolls the window instead of the page panel, so the router restores the page position on back and forward.
- `--fd-docs-row-3` and `--fd-docs-height` mark the visible page area like in the other layouts, so the sticky panels of API pages stay below the panel header.

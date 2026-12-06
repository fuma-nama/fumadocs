---
packages:
  'fumadocs-core': patch
---

### Keep server HTML while hydrating on small screens

- `useMediaQuery()` no longer replaces page content that is still hydrating with its Suspense fallback, like when the sidebar switches to its mobile mode.

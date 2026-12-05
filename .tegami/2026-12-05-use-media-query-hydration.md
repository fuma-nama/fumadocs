---
packages:
  'fumadocs-core': patch
---

### Keep page content that is still hydrating when a media query matches

- On small screens, the docs layout switching to its mobile sidebar no longer replaces page content that is still hydrating with its Suspense fallback.

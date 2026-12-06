---
packages:
  '@fumadocs/cli': patch
  'create-fumadocs-app': patch
---

### Lighter React Router and TanStack Start templates

- Templates load the not-found page on demand.
- TanStack Start templates load the page tree once in a `docs/route.tsx` layout route, instead of with every page navigation.

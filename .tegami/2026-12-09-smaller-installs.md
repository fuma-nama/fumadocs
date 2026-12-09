---
packages:
  'create-fumadocs-app': patch
  'fumadocs-preview': patch
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
---

### Smaller installs

- Templates no longer install `lucide-react` (49 MB). Install it to use its icons or `lucideIconsPlugin()`.
- Fumadocs UI no longer installs `@ramka/react` (3.5 MB).
- React Router and TanStack Start templates no longer install unused devtools, about 100 MB on React Router.
- `fumadocs-preview` is 1.2 MB smaller.

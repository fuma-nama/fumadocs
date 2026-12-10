---
packages:
  'create-fumadocs-app': patch
  'fumadocs-preview': patch
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
---

### Smaller installs

- Templates no longer install `lucide-react`. Install it to use its icons or `lucideIconsPlugin()`.
- React Router and TanStack Start templates no longer install unused devtools.
- Fumadocs UI bundles the part of `@ramka/react` it uses instead of installing it.
- `fumadocs-preview` is 1.2 MB smaller.

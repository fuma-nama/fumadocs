---
packages:
  'create-fumadocs-app': patch
  'fumadocs-preview': patch
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
---

### Smaller installs

- Templates no longer install `lucide-react`, 49 MB less: the icon of the first page is an inline SVG. Add `lucide-react` to use its icons or `lucideIconsPlugin()`.
- Fumadocs UI bundles the part of `@ramka/react` that the image viewer uses instead of installing the package, 3.5 MB less.
- React Router templates no longer install the unused `react-router-devtools`, about 100 MB less.
- TanStack Start templates no longer install the unused `@tanstack/react-router-devtools`.
- `fumadocs-preview` no longer ships a second copy of its styles and fonts, 1.2 MB less.

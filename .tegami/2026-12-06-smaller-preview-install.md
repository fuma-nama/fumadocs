---
packages:
  'fumadocs-preview': patch
  '@fumadocs/language': patch
  'create-fumadocs-app': patch
  '@fumadocs/content-collections': patch
  '@fumadocs/content': patch
  'fumadocs-docgen': patch
  '@fumadocs/local-content': patch
  '@fumadocs/mdx-remote': patch
  'fumadocs-epub': patch
  '@fumadocs/local-html': patch
  '@fumadocs/local-md': patch
  'fumadocs-obsidian': patch
---

### Smaller installs

- `fumadocs-preview` installs Shiki's languages and themes once instead of bundling three copies, about 18 MB less.
- `fumadocs-preview` no longer depends on `dotenv`.
- `@fumadocs/language` and the content source packages no longer ship source maps.
- `create-fumadocs-app` is 28 KB smaller.

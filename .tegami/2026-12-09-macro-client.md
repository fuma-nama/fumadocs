---
packages:
  'fumadocs-mdx': minor
  '@fumadocs/cli': patch
  'create-fumadocs-app': patch
---

### `client()` of Macro API collections

- `fumadocs-mdx`: client code reads a collection from `docs.client()`: `docs.client().getPage(path)` has `load()`, `preload()` and `body`, and `load()` returns the frontmatter with the content.
- `fumadocs-mdx`: refactored collections in the browser to only import the content of pages. The list of entries and the meta files are empty there.
- `fumadocs-mdx`: deprecated `preload()` and `body` on the entries of a collection. In client code, `docs.getPage(path)` still works, and its entry has the frontmatter once loaded.
- `fumadocs-mdx`: fixed the `node:fs/promises` warning of Vite when client code imports a collection.
- React Router and TanStack Start templates render pages from `docs.client()`.

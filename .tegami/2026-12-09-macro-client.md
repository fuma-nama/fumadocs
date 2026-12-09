---
packages:
  'fumadocs-mdx': minor
  '@fumadocs/cli': patch
  'create-fumadocs-app': patch
---

### `client()` of Macro API collections

- `fumadocs-mdx`: client code reads a collection from `docs.client()`: `docs.client().getPage(path)` has `load()`, `preload()` and `body` for the compiled content of a page.
- `fumadocs-mdx`: refactored collections in the browser to only import the content of pages. The frontmatter of every page, the meta files and the schemas stay on the server.
- `fumadocs-mdx`: deprecated `preload()` and `body` on the entries of a collection. In client code, `docs.getPage(path)` still works, and its entry has the frontmatter as written in the file once loaded.
- `fumadocs-mdx`: fixed the `node:fs/promises` warning of Vite when client code imports a collection.
- React Router and TanStack Start templates render pages from `docs.client()`, with their title and description from the route loader.

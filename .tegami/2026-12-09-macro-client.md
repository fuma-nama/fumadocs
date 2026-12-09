---
packages:
  'fumadocs-mdx': minor
  '@fumadocs/cli': patch
  'create-fumadocs-app': patch
---

### `client()` of Macro API collections

- Client code renders pages from `docs.client()`, which only loads their compiled content.
- Refactored collections in client code to import the content of pages only: read frontmatter and meta files on the server.
- Deprecated `preload()` and `body` on the entries of a collection, in favour of `client()`.
- Fixed the `node:fs/promises` warning of Vite when client code imports a collection.
- React Router and TanStack Start templates use `docs.client()`.

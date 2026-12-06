---
packages:
  'fumadocs-mdx': patch
  'fumadocs-core': patch
---

### Faster builds and page loads

- `fumadocs-mdx` compiles a content file once for all environments of a Vite build, like the client and the server of React Router.
- `fumadocs-mdx` no longer applies the schema of JSON and YAML meta files twice on Turbopack.
- `serializePageTree()` serializes each page tree once, instead of on every page load.
- The built-in search index uses less than a third of its previous memory on the server, and its static export is about 30% smaller.

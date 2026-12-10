---
packages:
  'fumadocs-mdx': patch
---

### Reload the config when its imports change on Vite

- The dev server reloads `source.config.ts` after you edit a file that it imports.
- A config that fails to reload is reported, and the dev server keeps running.

---
packages:
  fumadocs-core: patch
  '@fumadocs/satteri': patch
---

### Prefix package names starting with `npm` or `npx` in `package-install` blocks

- `package-install` code blocks for packages such as `npm-check-updates`, `npx-cli`, or `npm` now get `npm install` prepended instead of being treated as `npm` commands.

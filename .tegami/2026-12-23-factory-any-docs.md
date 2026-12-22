---
packages:
  '@fumadocs/factory': minor
---

### Support any docs framework

- Factory can update docs built with other frameworks, like Docusaurus, Starlight, VitePress, or MkDocs. Create the config with `npx @fumadocs/factory run --init`.
- `source` is optional, and accepts any object that lists your pages.
- Plugins can set `instructions` for every run, and `updates` for weekly upgrades.

### Improve Fumapress support

- `run --init` creates the config of Fumapress sites.
- Weekly upgrades include the packages of Fumapress.

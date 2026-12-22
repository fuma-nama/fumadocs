---
packages:
  '@fumadocs/factory': minor
---

### Support docs without Fumadocs

- Factory can maintain docs of any framework, like Docusaurus, Starlight, VitePress, or MkDocs. The setup run writes the config: `npx @fumadocs/factory run --init`.
- `source` is optional, and accepts any object that lists your pages.
- Plugins can add `instructions` for the agent, and `updates` for weekly upgrades.

### Improve Fumapress support

- The setup run creates the config of Fumapress sites.
- Weekly upgrades include the packages of Fumapress.

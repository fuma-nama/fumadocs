---
packages:
  '@fumadocs/cli': patch
---

### Install integration components by name

- `fumadocs add` installs components of other registries as `<registry>/<name>`, like `openapi/page` in the docs.
- The component list of `fumadocs add` covers every registry, including AsyncAPI, GraphQL and Story, under those names.
- An unknown component name is reported with the available ones.

---
packages:
  '@fumadocs/cli': patch
---

### Install integration components by name

- `fumadocs add openapi/page` and other `<registry>/<component>` names install from that registry, like the AsyncAPI and GraphQL commands in the docs.
- The component list of `fumadocs add` includes AsyncAPI and GraphQL, and outside a terminal it names components of other registries that way.

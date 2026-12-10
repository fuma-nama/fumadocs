---
packages:
  '@fumadocs/cli': patch
  'create-fumadocs-app': patch
---

### `docsClient` in templates

- React Router and TanStack Start templates export `docsClient` from `lib/source.ts` for client code, and keep the collection private.

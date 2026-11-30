---
packages:
  'fumadocs-core': patch
  '@fumadocs/cli': patch
---

### Orama Cloud `locale` option

- Deprecated the `locale` option of the Orama Cloud search clients, it never had an effect. Each locale has its own index, search it with `params.datasources`.
- The Orama Cloud search dialog from `@fumadocs/cli` no longer passes `locale`.

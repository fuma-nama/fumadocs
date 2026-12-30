---
packages:
  '@fumadocs/factory': minor
---

### Answer readers from your docs with `source`

- Pass `source` to `factory.chat()`, like in `factory.config.ts`. It replaces the `docs` in `knowledge` that you had to write, with a search of its own.
- `knowledge` is optional, for what readers can look up next to your docs.
- Answers use the pages in the language of the reader.

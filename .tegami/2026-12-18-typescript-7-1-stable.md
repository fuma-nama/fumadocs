---
packages:
  'fumadocs-twoslash': patch
  'fumadocs-typescript': patch
  '@fumadocs/story': patch
---

### TypeScript 7.1

- Twoslash, type tables and story controls run on the stable `typescript@7.1`, instead of `7.1.0-beta`.
- The Twoslash hover text of members and generic calls matches TypeScript's quick info, like `(property) Box<string>.value` and `function pick<readonly ["x"]>(values: readonly ["x"])`.

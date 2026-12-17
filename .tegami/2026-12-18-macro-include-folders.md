---
packages:
  'fumadocs-mdx': patch
---

### Fix folders in `macro.include`

- Patterns with a folder, like `lib/**/*.ts` and `../../packages/**/*.ts`, now match in every bundler.

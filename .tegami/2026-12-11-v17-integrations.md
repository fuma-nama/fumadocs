---
packages:
  '@fumadocs/mdx-remote': major
  'fumadocs-typescript': major
  'fumadocs-docgen': major
---

### Removed deprecated APIs

- MDX Remote: replaced `imageDir` with `remarkImageOptions.publicDir`.
- MDX Remote: replaced `skipRender`, `compileMDX()` and `executeMdx()` with the compiler of `createCompiler()`.
- TypeScript: replaced the `shiki` option with `highlighter`.
- Docgen: replaced `remarkInstall` and `remarkShow` with `remarkNpm` and `<show when>` of Fumadocs Core.

---
packages:
  'fumadocs-core': major
  'fumadocs-ui': major
  '@fumadocs/base-ui': major
  '@fumadocs/radix-ui': major
  'fumadocs-typescript': major
  'fumadocs-openapi': major
  '@fumadocs/asyncapi': minor
  '@fumadocs/graphql': minor
  '@fumadocs/satteri': minor
  '@fumadocs/local-html': minor
  'fumadocs-python': minor
  'fumadocs-twoslash': patch
---

### Highlights replaces Shiki

- Code is highlighted with [Highlights](https://diffs.com/highlights) instead of Shiki, which is no longer installed.
- `rehypeCode` keeps its Shiki options: `theme` and `themes` take Shiki theme names or Highlights themes, and Shiki transformers still run.
- Removed the `langs`, `lazy` and `engine` options of `rehypeCode`, and TextMate themes and grammars.
- Removed `fumadocs-core/highlight/shiki`, `highlight/shiki/full`, `highlight/shiki/react` and `highlight/client`: use `createHighlights()`.
- `createHighlights()` accepts theme names, call `loadLanguage()` before `codeToHast()`.
- Refactored `DynamicCodeBlock` of `dynamic-codeblock.core` to take a `highlighter` and `components`.
- `fumadocs-twoslash` no longer needs `shiki`.

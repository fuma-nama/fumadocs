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
- Removed the `langs`, `lazy` and `engine` options of `rehypeCode`, and its TextMate themes and grammars: use Shiki through `createShikiHighlighter()` to keep them.
- `createShikiHighlighter()` from `fumadocs-core/highlight/shiki` needs `shiki` installed, and takes your own Shiki instance.
- Removed `createShikiFactory()`, `highlight/shiki/full`, `highlight/shiki/react` and `highlight/client`: use `createHighlights()`, or Shiki's `createHighlighter()` with `createShikiHighlighter()`.
- `createHighlights()` loads only the languages in use, also in the browser: call `loadLanguage()` before `codeToHast()`.
- `createHighlights()` passes its options to Highlights, like `theme` and `defaultColor`.
- Refactored `highlight()`, `highlightHast()` and `ServerCodeBlock` to take a `highlighter` in place of Shiki options like `themes`.
- Refactored `DynamicCodeBlock` of `dynamic-codeblock.core` to take a `highlighter` and `components`.
- Refactored `options.themes` of `DynamicCodeBlock` to take themes from `@pierre/highlights/themes` in place of Shiki theme names.
- `fumadocs-twoslash` no longer needs `shiki`.

---
packages:
  'fumadocs-core': patch
  '@fumadocs/satteri': patch
---

### Keep earlier Markdown edits of a node

- `s.stringify(node)` in `replaceSource()` now applies the edits other plugins made to the node before it.
- Including a file with `<include lang="npm">` or `lang="mermaid"` now gives its code block in processed Markdown.
- Including a `<section id>` written on one line keeps its content in a paragraph.

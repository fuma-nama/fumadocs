---
packages:
  fumadocs-core: patch
  '@fumadocs/satteri': patch
---

### Include sections by headings in components

- `<include>./page.mdx#heading</include>` of a heading in a component like `<Step>` no longer includes the steps after it.
- Sätteri finds headings inside components.

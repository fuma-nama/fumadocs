---
packages:
  'fumadocs-core': patch
  '@fumadocs/satteri': patch
---

### Include a section by the ID of its heading

- `<include>./a.mdx#install</include>` finds step headings like `### 1. Install` and headings with `[toc]` or `[!toc]` by the ID they have on the page. Anchors of the authored text, like `#1-install`, still work.

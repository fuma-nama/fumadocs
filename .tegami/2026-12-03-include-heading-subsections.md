---
packages:
  'fumadocs-core': patch
  '@fumadocs/satteri': patch
---

### Include the sub-headings of a section

`<include>file.mdx#heading</include>` now includes the content up to the next heading of the same or a higher level, so a `## Installation` section keeps its `### npm` and `### yarn` subsections. Before, it stopped at the first heading of any level.

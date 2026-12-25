---
packages:
  '@fumari/image-size': patch
---

### Read the size of SVG images with comments or spaced attributes

- Elements in a comment before `<svg>` are no longer taken for the root element.
- Attributes of `<svg>` can have `>` in values and spaces around `=`.

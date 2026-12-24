---
packages:
  '@fumari/image-size': patch
---

### Read the size of more SVG images

- A `viewBox` can separate its values with commas, several spaces or line breaks, like `0,0,100,50`.
- Attributes like `data-height` or `data-viewBox` are no longer read as the size, and an empty `width` or `height` falls back to the `viewBox`.
- Tags in comments before `<svg>` are skipped, and the `<svg>` tag can have a `>` in attribute values or spaces around `=`.

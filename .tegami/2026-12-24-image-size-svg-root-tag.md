---
packages:
  '@fumari/image-size': patch
---

### Read the size of SVG images with comments or spaced attributes

- An element in a comment before `<svg>` is no longer taken for the root element.
- The `<svg>` tag can have a `>` in attribute values, and spaces around `=`.
- Text like `width="1"` inside of another attribute, and comments in `<?` declarations are ignored.

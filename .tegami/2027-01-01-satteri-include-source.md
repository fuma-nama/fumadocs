---
packages:
  '@fumadocs/satteri': patch
---

### Embed included content like the unified compiler

- A multi-line `<include>` in a list item or blockquote of an included file no longer splits the list or fails the build.
- Including an indented section keeps the nesting of its lists.
- An included code file no longer ends with an empty line.
- Included files are parsed on their own: link definitions aren't shared between them, and an `<include>` in the middle of a paragraph replaces the paragraph.

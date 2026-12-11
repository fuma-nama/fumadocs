---
packages:
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
---

### Inline TOC without JavaScript

- `InlineTOC` is a native `<details>`: it opens before the page hydrates and without JavaScript, and its links are in the server HTML. It takes the props of `<details>`, with `items` and `defaultOpen`.
- The chevron of `InlineTOC` turns when it is open in `@fumadocs/base-ui`.

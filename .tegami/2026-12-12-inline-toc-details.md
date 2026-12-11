---
packages:
  'fumadocs-ui': minor
  '@fumadocs/base-ui': minor
---

### Inline TOC without JavaScript

- `InlineTOC` opens before the page hydrates and without JavaScript, and its links are in the server HTML.
- Refactored `InlineTOC` into a native `<details>`: it takes the props of `<details>` with `items` and `defaultOpen`, `onToggle` replaces `onOpenChange`, and `disabled`, `render`, `asChild` and a function `className` are no longer accepted.
- The chevron of `InlineTOC` turns when it is open in `@fumadocs/base-ui`.

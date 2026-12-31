---
packages:
  '@fumadocs/satteri': minor
  'fumadocs-mdx': minor
  '@fumadocs/astro': patch
---

### Sätteri 0.12

- `satteri` ^0.12.0 is required.
- Text like `10:30`, `16:9` or `localhost:3000` no longer loses the part after the colon, including in heading IDs and image descriptions.
- Text directives like `:kbd[K]` are disabled by default. Set `features: { directive: true }` to use them in your plugins.
- `::leaf` and `:::container` directives work as before.

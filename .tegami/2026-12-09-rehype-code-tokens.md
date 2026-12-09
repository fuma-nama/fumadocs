---
packages:
  'fumadocs-core': minor
  'fumadocs-mdx': minor
  '@fumadocs/satteri': minor
  '@fumadocs/mdx-remote': minor
  '@fumadocs/content-collections': minor
  '@fumadocs/astro': patch
---

### Smaller highlighted code in MDX

- Refactored: MDX pages compile the tokens of code blocks into HTML, so pages are smaller and build faster.
- The `span` of MDX components no longer applies to tokens. Set `rehypeCodeOptions: { tokens: 'jsx' }` to keep it.
- `rehypeCode()` of `fumadocs-core` accepts the `tokens` option.

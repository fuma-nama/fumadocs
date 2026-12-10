---
packages:
  'fumadocs-core': patch
  'fumadocs-mdx': patch
  '@fumadocs/satteri': patch
  '@fumadocs/mdx-remote': patch
  '@fumadocs/content-collections': patch
  '@fumadocs/astro': patch
---

### Smaller highlighted code in MDX

- MDX pages compile the tokens of code blocks into HTML, so pages are smaller and build faster: about 30% less build time on a 300-page site.
- The `span` of MDX components no longer applies to tokens. Set `rehypeCodeOptions: { tokens: 'jsx' }` to keep it.
- `rehypeCode()` of `fumadocs-core` accepts the `tokens` option, and Sätteri uses it instead of its own.

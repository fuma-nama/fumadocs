---
packages:
  'fumadocs-core': minor
  'fumadocs-mdx': minor
  '@fumadocs/satteri': minor
  '@fumadocs/mdx-remote': minor
  '@fumadocs/content-collections': minor
  '@fumadocs/astro': patch
---

### Highlighted code compiles to HTML in MDX

A highlighted line now compiles to the HTML of its tokens, not to an element per token. Pages render the same. A site of 842 pages builds with 15% less CPU time with Next.js, with the MDX compiler and with Sätteri.

- `rehypeCode()` and `rehypeCodeFromHighlighter()` of `fumadocs-core` accept `tokens: 'html'` with the MDX compiler too, like with Sätteri.
- Refactored: the MDX presets of Fumadocs set `tokens: 'html'`. The `span` of MDX components no longer applies to tokens, set `rehypeCodeOptions: { tokens: 'jsx' }` to keep it.
- Astro keeps `tokens: 'jsx'`, it renders code blocks itself.

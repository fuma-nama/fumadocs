---
packages:
  'fumadocs-mdx': patch
  '@fumadocs/astro': patch
---

### Frontmatter in code parsed like its page

- `fumadocs-mdx` finds frontmatter in code with the parser of the page's compiler, including Sätteri with the Markdown features of its collection.
- `@fumadocs/astro` parses frontmatter in code and link references with the Markdown features of the project, so pages with math or other enabled syntax load.

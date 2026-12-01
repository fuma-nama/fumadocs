---
packages:
  'fumadocs-core': patch
---

### Empty frontmatter

- An empty frontmatter block (`---` right before `---`) is read as frontmatter, so a thematic break later in the content no longer ends it.

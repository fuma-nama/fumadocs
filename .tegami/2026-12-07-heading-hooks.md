---
packages:
  'fumadocs-core': patch
  '@fumadocs/satteri': patch
---

### Heading hooks

- Plugins can read their own syntax in headings with `headingHooks`, independent of the order of plugins.
- Heading IDs and search records leave out the syntax of TOC markers and steps: `## Changelog [!toc]` gets `#changelog`, `### 1. Install` gets `#install`.

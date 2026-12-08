---
packages:
  fumadocs-core: patch
  fumadocs-obsidian: patch
---

### Resolve relative links to pages with hashes or question marks in their file names

Markdown links using percent escapes for these characters now resolve to the generated page URL, including any query or heading fragment.

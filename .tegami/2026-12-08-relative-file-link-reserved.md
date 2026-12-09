---
packages:
  fumadocs-core: patch
  fumadocs-obsidian: patch
---

### Resolve relative links to files with reserved characters in their names

- Relative Markdown links with percent-encoded `#`, `?` and other reserved characters, like `./C%23.md`, resolve to their pages.
- Obsidian links to notes with `%` or `?` in their file names resolve to their pages.

---
packages:
  'fumadocs-core': patch
---

### Keep blank lines of code blocks in Markdown output

- Code blocks with two or more blank lines in a row, common in Python, now keep them in `getText('processed')`, `llms-full.txt` and `.md` pages, also in lists.

---
packages:
  '@fumadocs/cli': patch
---

### Print the Markdown syntax in the write guide

- `agent write` ends with the Markdown page of the docs, and has a table for picking the right syntax.
- The guides choose from the color schemes, layouts and templates of Fumadocs, and ask to confirm facts in the code.

### Set up type tables and Twoslash without a cache

- `feature type-table` and `feature twoslash` no longer add a cache, which kept outdated types after an imported file changed.

### Describe the home page to search engines

- `feature home` says how to set the title and description of the home page.

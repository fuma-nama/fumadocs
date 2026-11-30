---
packages:
  'fumadocs-typescript': patch
---

### Inline type tables

- Each `<AutoTypeTable type="..." />` without `name` has its own id, so pages with several inline type tables no longer repeat ids.
- Inline type tables no longer get a `### $Fumadocs` heading in page Markdown.

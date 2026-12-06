---
packages:
  'fumadocs-python': patch
---

### Fix `/` and `*` markers in function signatures

- Keyword-only parameters after `*args` no longer get an extra `*` (or `/`), and positional-only parameters before `*args` or at the end keep their `/`.

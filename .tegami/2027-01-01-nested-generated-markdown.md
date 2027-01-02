---
packages:
  'fumadocs-core': patch
  '@fumadocs/satteri': patch
---

### Keep `ts2js` code blocks and admonitions in processed Markdown

- With `getText('processed')`, `ts2js` code blocks were missing, and admonitions in components like `<Step>` were cut off.

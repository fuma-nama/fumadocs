---
packages:
  fumadocs-ui: patch
---

### Show plain code when highlighting fails

`DynamicCodeBlock` no longer crashes the page when its highlighter can't load, like with a Content Security Policy that blocks WebAssembly.

---
packages:
  'fumadocs-openapi': patch
  '@fumadocs/asyncapi': patch
---

### Playgrounds with blocked storage

- The playground and its server selector work where `localStorage` and `sessionStorage` are blocked, like with site data blocked, instead of throwing.

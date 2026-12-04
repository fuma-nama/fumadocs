---
packages:
  'fumadocs-openapi': patch
---

### Fix cURL examples for HEAD requests

Copying a cURL example for a bodyless `HEAD` operation now prints the response headers and exits successfully when the server reports a nonzero `Content-Length`.

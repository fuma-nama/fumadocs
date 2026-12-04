---
packages:
  'fumadocs-openapi': patch
---

### Fix cURL examples for HEAD requests

- cURL examples of `HEAD` operations use `--head`, so they no longer wait for a response body.

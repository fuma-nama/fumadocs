---
packages:
  'fumadocs-openapi': patch
---

### Fix the API proxy behind reverse proxies

- The proxy of `createProxy()` no longer fails with "fetch failed" when a reverse proxy such as Nginx adds `Connection: upgrade` or `Transfer-Encoding` to requests.

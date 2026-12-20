---
packages:
  'fumadocs-openapi': patch
---

### Persist playground secrets

- Add the opt-in `dangerouslyPersistSecrets` option: auth values, OAuth client credentials and refresh tokens are kept in `localStorage`, and expired access tokens are refreshed before sending requests.

---
packages:
  '@fumadocs/asyncapi': patch
---

### Preserve the WebSocket endpoint path

- The playground and WebSocket code samples preserve a trailing slash in the server endpoint when there is no separate channel path.

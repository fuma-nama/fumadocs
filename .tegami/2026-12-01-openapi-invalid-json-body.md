---
packages:
  'fumadocs-openapi': patch
---

### Don't send a JSON body that doesn't parse

- When the playground's JSON editor holds invalid JSON, Send (and Cmd/Ctrl+Enter) stops and shows the parse error, instead of sending the last valid body, which is often the example.

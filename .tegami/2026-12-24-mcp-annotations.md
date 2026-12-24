---
packages:
  'fumadocs-core': patch
---

### Mark MCP tools as read-only

- The tools of `fumadocs-core/mcp` have `readOnlyHint` and `openWorldHint` annotations, so clients can run them without asking for approval.

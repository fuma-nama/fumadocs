---
packages:
  '@fumadocs/asyncapi': patch
---

### Deduplicate channel messages with percent-encoded references

The WebSocket playground uses the same message ID for a channel definition and an operation reference that percent-encodes the ID.

---
packages:
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
  '@fumadocs/ai-chat': patch
---

### Work where storage is blocked

- Tabs with `groupId`, `Banner` with `id` and the AI chat draft no longer throw where `localStorage` and `sessionStorage` are blocked.

---
packages:
  '@fumadocs/notion': patch
---

### Fix Notion pages in server components

- `NotionRenderer` no longer fails with "createContext is not a function" on frameworks with React Server Components.

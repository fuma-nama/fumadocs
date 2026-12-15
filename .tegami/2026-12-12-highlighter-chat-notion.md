---
packages:
  '@fumadocs/ai-chat': minor
  '@fumadocs/notion': patch
---

### Highlighter for AI chat and Notion

- `AIChatProvider` takes a `highlighter` for the code blocks of answers, and requires Fumadocs 17.
- `highlightCode` of `NotionRenderer` accepts a highlighter, like `createShikiHighlighter()`.
- `@fumadocs/notion` needs `fumadocs-ui` 16.17.8 or later.

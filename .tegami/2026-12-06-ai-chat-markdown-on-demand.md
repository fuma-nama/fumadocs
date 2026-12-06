---
packages:
  '@fumadocs/ai-chat': patch
---

### AI chat answers

- The Markdown renderer for answers loads when the chat opens, instead of with every page.
- Code blocks in answers are highlighted with `@pierre/highlights` instead of Shiki.
- Requires `fumadocs-ui` 16.17.8 or later.

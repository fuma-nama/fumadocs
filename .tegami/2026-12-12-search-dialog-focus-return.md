---
packages:
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
---

### Search dialog returns focus on close

- Closing the search dialog returns focus to the element that had it before the dialog opened, instead of the page body.

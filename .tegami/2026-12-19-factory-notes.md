---
packages:
  '@fumadocs/factory': patch
---

### Notes for services that call the model themselves

- `@fumadocs/factory/agent` exports `notesFor()`, which shortens a full context with notes of the model like `run()` does.

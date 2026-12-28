---
packages:
  'fumadocs-obsidian': patch
---

### Resolve links relative to their note

- Links like `[Note](folder/note.md)` and `[[folder/note]]` resolve from the folder of their note when the vault has no such path, the format of Obsidian's "Relative path to file" setting.

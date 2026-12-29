---
packages:
  '@fumadocs/factory': patch
---

### Fix plugin hooks and combined jobs

- `changed()` includes the files that earlier plugins wrote, and uncommitted changes with `--since`.
- The agent can no longer change ignored files that a hook wrote.
- Pull requests of the `upgrade` job together with other jobs handle comments like other upgrades.
- A new docs site can have only pages from hooks.

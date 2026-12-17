---
packages:
  'create-fumadocs-app': patch
---

### Fumadocs Factory

- Set up [Fumadocs Factory](https://fumadocs.dev/docs/cli/factory) in your new project with the prompt, or with `--factory <provider/model>`.
- If a feature leaves something for you to do, like adding a secret, the CLI tells you at the end.

### Notes in Template Plugins

- Template plugins can show instructions to the user with `note()`, and `create()` returns them as `notes`.
- Template plugins receive the chosen `packageManager`, and run after the Git repository is initialized.

### Type Checks in New TanStack Start Projects

- `types:check` works before you run `dev` for the first time.

---
packages:
  'create-fumadocs-app': patch
---

### Fumadocs Factory

- Set up [Fumadocs Factory](https://fumadocs.dev/docs/cli/factory) in your new project from the features list, or with `--factory <provider/model>`.
- If a feature leaves something for you to do, like adding a secret, or the initial commit fails, the CLI tells you at the end.

### Fewer Prompts

- The CLI asks for the project name, the template and the features to add, then only about the features you pick.
- The template list names each framework, with a hint only where it helps you choose.
- The last screen lists the commands to run next, including the install command when packages weren't installed.

### Notes in Template Plugins

- Template plugins can show instructions to the user with `note()`, and `create()` returns them as `notes`.
- The `packageJson`, `readme` and `afterWrite` hooks of template plugins receive the chosen `packageManager`, and run after `initializeGit` creates the Git repository.

### Type Checks in New TanStack Start Projects

- `types:check` works before you run `dev` for the first time.

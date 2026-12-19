---
packages:
  'create-fumadocs-app': patch
---

### Fumadocs Factory

- Set up [Fumadocs Factory](https://fumadocs.dev/docs/cli/factory) in your new project from the features list, or with `--factory <provider/model>`.
- If a feature leaves something for you to do, like adding a secret, the CLI tells you at the end.

### Fewer Prompts

- The CLI asks for the project name, the template and the features to add, then only about the features you pick.
- The template list names each framework, with a hint only where it helps you choose.
- The last screen lists the commands to run next, including the install command when packages weren't installed.

### Existing Folders

- With `--yes` or in CI, the CLI stops when the project folder isn't empty, instead of writing into it.
- A folder with only `.git`, like a clone of a new repository, counts as empty and gets the initial commit.
- When you decline to delete the files of a folder, the CLI stops without creating anything, and deleting them keeps `.git`.

### Reported Failures

- When installing packages fails, the CLI says so and lists the install command in the next steps.
- When the initial commit fails, the CLI keeps the repository and shows the error from Git at the end.

### Notes in Template Plugins

- Template plugins can show instructions to the user with `note()`, and `create()` returns them as `notes`.
- `create()` returns `installed`, which is `true` only when the packages were installed.
- The `packageJson`, `readme` and `afterWrite` hooks of template plugins receive the chosen `packageManager`. With `initializeGit`, they run after `create()` tries to create the Git repository.

### Type Checks in New TanStack Start Projects

- `types:check` works before you run `dev` for the first time.

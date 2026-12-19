## @fumadocs/factory@0.0.3

### One upgrade pull request per repository

- The docs sites of a monorepo share one pull request for the weekly upgrade of Fumadocs, so their lockfile changes no longer conflict.

## @fumadocs/factory@0.0.2

### Several docs sites in one repository

- Factory works in monorepos with several docs sites: each one gets its own runs and pull requests, with its folder in the branch name and the title.
- A docs site ignores changes in the folders of other docs sites, and the agent can't edit them.
- A comment on a pull request of Factory only runs the agent of its docs site.
- `fumadocs feature factory` finds the module of your loader, like `loaders/source.ts`, instead of assuming `lib/source.ts`.
- The workflow of `fumadocs feature factory` runs the agent for every folder with `factory.config.ts`, so all docs sites of a monorepo share it.

### Notes for services that call the model themselves

- `@fumadocs/factory/agent` exports `notesFor()`, which shortens a full context with notes of the model like `run()` does.

## @fumadocs/factory@0.0.1

### Fumadocs Factory

- An AI agent that updates your docs when the code changes, and opens pull requests for you to review. See the [docs](https://fumadocs.dev/docs/cli/factory).
- Set it up in GitHub Actions with `npx @fumadocs/cli feature factory`, using any model of AI Gateway.
- It loads all pages of your `loader()` after its edits to find mistakes.
- `run --init` lets it finish the setup for your project.
- Ask for docs by labeling an issue with `docs`, or by mentioning `@fumadocs` in a comment.
- Get the Fumadocs packages upgraded every week, with the migrations of your code.
- Keep docs up to date with code in other repositories.
- Update the docs of your current branch with `npx --no @fumadocs/factory run --since main`.
- Use it without an API key or a workflow on [Fumadocs Factory Cloud](https://fumadocs.dev/docs/cli/factory/cloud).

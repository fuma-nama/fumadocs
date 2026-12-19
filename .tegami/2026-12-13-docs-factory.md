---
packages:
  '@fumadocs/factory': patch
  '@fumadocs/cli': patch
---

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

---
packages:
  '@fumadocs/factory': patch
  '@fumadocs/cli': patch
---

### Fumadocs Factory

- An AI agent that updates your docs when the code changes, and opens pull requests for you to review. See the [docs](https://fumadocs.dev/docs/cli/factory).
- Set it up in GitHub Actions with `npx @fumadocs/cli feature factory`, using any model of AI Gateway.
- Ask for docs by labeling an issue with `docs`, or by mentioning `@fumadocs` in a comment.
- Get the Fumadocs packages upgraded every week, with the migrations of your code.
- Update the docs of your current branch with `npx --no @fumadocs/factory run --since main`.
- Find broken links and pages missing from the sidebar with `npx --no @fumadocs/factory check`, which uses no AI.

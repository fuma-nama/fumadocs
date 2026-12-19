# @fumadocs/factory

An AI agent that updates your [Fumadocs](https://fumadocs.dev) docs when the code changes. It runs in your GitHub Actions, and opens pull requests for you to review.

Set it up in the folder of your docs site:

```bash
npx @fumadocs/cli feature factory
```

You can also run it on your machine, to update the docs of your current branch:

```bash
export AI_GATEWAY_API_KEY=your-key
npx --no @fumadocs/factory run --since main
```

Read the [documentation](https://fumadocs.dev/docs/cli/factory) for the details.

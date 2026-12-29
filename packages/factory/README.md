# @fumadocs/factory

An AI agent that updates your docs when the code changes. It runs in your GitHub Actions, and opens pull requests for you to review.

Set it up in the folder of your [Fumadocs](https://fumadocs.dev) site, or see the setup for [other frameworks](https://fumadocs.dev/docs/integrations/factory#other-frameworks):

```bash
npx @fumadocs/cli feature factory
```

You can also run it on your machine, to update the docs of your current branch:

```bash
export AI_GATEWAY_API_KEY=your-key
npx --no @fumadocs/factory run --since main
```

Read the [documentation](https://fumadocs.dev/docs/integrations/factory) for the details.

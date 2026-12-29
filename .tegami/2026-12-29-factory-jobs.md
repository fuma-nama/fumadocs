---
packages:
  '@fumadocs/factory': minor
---

### Jobs

- Add regular work on your docs with `jobs`, like fixing examples every month.
- Start a job with `run --job <name>`, or with the `job` input of the workflow. It replaces `run --upgrade`.
- Weekly upgrades are the job `upgrade`. Replace `upgrade: false` with `jobs: { upgrade: false }`, and `updates` of plugins with a job.

### Hooks for plugins

- Run scripts around the agent with `beforeAgent` and `afterAgent`, like to generate or translate pages.
- Update translations of General Translation in the same pull request with `generalTranslation()` from `@fumadocs/factory/plugins`.
- Plugins need a `name`.

### Connect your app to Factory Cloud

- Collect input like feedback in a source, start runs, and answer readers in an AI chat with `@fumadocs/factory/cloud`.

### Refactored the input of knowledge sources

- `search` takes `{ query }` instead of the query.

---
packages:
  '@fumadocs/factory': minor
---

### Jobs

- Repeat work on your docs with `jobs`, like fixing broken examples every month.
- Start a job with `run --job <name>`, or with the `job` input of the workflow. It replaces `run --upgrade`.
- Weekly upgrades are the job `upgrade`. Replace `upgrade: false` with `jobs: { upgrade: false }`, and `updates` of plugins with a job.

### Hooks for plugins

- Generate files before or after the agent runs with `beforeAgent` and `afterAgent`.
- Update translations of General Translation in the same pull request with `generalTranslation()` from `@fumadocs/factory/plugins`.
- Plugins need a `name`.

### SDK for Factory Cloud

- Collect feedback, answer readers in an AI chat, and start runs from your app with `@fumadocs/factory/cloud`.

### Refactored the input of knowledge sources

- `search` takes `{ query }` instead of the query.

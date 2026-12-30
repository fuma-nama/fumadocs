## @fumadocs/factory@0.2.4

### Updates for pushes are the job `sync`

- `jobs: { sync: false }` in `factory.config.ts` stops pushes from starting Factory.
- `--job sync` and the `job` input of the workflow start it by hand.
- The name `sync` is reserved, rename your own job if it has it.

## @fumadocs/factory@0.2.3

### Keep the built-in design when Factory creates a docs site

New docs sites use the built-in layouts, components and landing page with your brand, unless you ask for something else.

## @fumadocs/factory@0.2.2

### Create sites with the guides of Fumapress

- New sites with Fumapress follow `npx fumapress agent`, which describes the files and options they have.
- The landing page of a new site keeps its design, and the agent writes its content.

## @fumadocs/factory@0.2.1

### Answer readers from your docs with `source`

- Pass `source` to `factory.chat()`, like in `factory.config.ts`. It replaces the `docs` in `knowledge` that you had to write, with a search of its own.
- `knowledge` is optional, for what readers can look up next to your docs.
- Answers use the pages in the language of the reader.

### Fix plugin hooks and combined jobs

- `changed()` includes the files that earlier plugins wrote, and uncommitted changes with `--since`.
- The agent can no longer change ignored files that a hook wrote.
- Pull requests of the `upgrade` job together with other jobs handle comments like other upgrades.
- A new docs site can have only pages from hooks.

### Create docs sites with Fumapress

Factory can write the docs, look and landing page of a new Fumapress site.

## @fumadocs/factory@0.2.0

### Link to the new location of the Factory docs

- The docs of Factory are now at `https://fumadocs.dev/docs/integrations/factory`.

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

## @fumadocs/factory@0.1.1

### Improve network access during runs

- Allow Google Fonts, jsDelivr, unpkg, and the docs of Node.js and popular frameworks by default.
- Name the domains that a command couldn't reach, for the agent and in failed checks.

## @fumadocs/factory@0.1.0

### Upgrade across major versions with a guide

- Upgrades to a new major version of Fumadocs follow its [migration guide](https://fumadocs.dev/docs/upgrade) instead of the release notes.
- The agent keeps more of what it has read during a large upgrade.

### Support any docs framework

- Factory can update docs built with other frameworks, like Docusaurus, Starlight, VitePress, or MkDocs. Create the config with `npx @fumadocs/factory run --init`.
- `source` is optional, and accepts any object that lists your pages.
- Plugins can set `instructions` for every run, and `updates` for weekly upgrades.

### Improve Fumapress support

- `run --init` creates the config of Fumapress sites.
- Weekly upgrades include the packages of Fumapress.

### Improve accuracy and writing

- Agents can delegate parts of large tasks to other agents, which share the limits of the run.
- Agents run code to confirm facts, and report what they couldn't confirm in their summary.
- Agents can search the web when their model runs on AI Gateway.
- Agents know which tools their shell has, and prefer code and tables over long paragraphs.

### Improve follow-up requests

- Agents know which comments of a thread are their own.
- Agents see the edits of their earlier runs when they continue a pull request.

### Add knowledge sources

- Added `knowledge` to the config and plugins: let the agent search and read your own sources, like tickets or a wiki.
- To turn the web search off, set `web: false` in `knowledge`.

### Create docs sites

- [Factory Cloud](https://factory.fumadocs.dev) can make the docs site of a repository without docs.
- A run that something stopped can go on with a new site from its pull request.

### More steps

- The `steps` limit is 2,000 by default, so long runs end by their time.

## @fumadocs/factory@0.0.6

### Tell requests from other comments

- Issues, pull requests and comments can no longer pass their text off as the request of a maintainer.

## @fumadocs/factory@0.0.5

### Keep more work of a run

- Keep resolved merge conflicts when the time of a run ends during the installation of packages.
- Leave out what an installation, a build or a check wrote when the time of a run interrupted it.
- Answers to questions no longer end with the title and summary of a pull request.
- Summaries no longer say that checks couldn't run when Factory runs them afterwards.

### Start on every mention

- The GitHub workflow no longer misses `@fumadocs` in emphasis, like `_@fumadocs please_`.

## @fumadocs/factory@0.0.4

### Work on pull requests with Factory

- Comment `@fumadocs` on any pull request to update or review its docs.
- Ask for changes in a review, with one run for all of its comments.
- Get suggestions on pull requests from forks.
- Ask about closed issues and merged pull requests.
- Let Factory resolve the merge conflicts of its pull requests.
- Push to a pull request while Factory works on it.
- Comment on a line to only ask the docs site of that file, in a repository with several.

### Set up Factory on more sites

- Build the workspace packages that your site imports before a run.
- Detect the package manager from the closest lockfile, including Yarn 2 and later.

### Treat Fumapress sites as Waku or Astro apps

- Use the [plugins of Fumapress](https://press.fumadocs.dev/docs/plugins) for features, the CLI no longer refuses to add its own.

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

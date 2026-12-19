---
packages:
  '@fumadocs/factory': patch
  '@fumadocs/cli': patch
---

### Several docs sites in one repository

- Factory works in monorepos with several docs sites: each one gets its own runs and pull requests, with its folder in the branch name and the title.
- A docs site ignores changes in the folders of other docs sites, and the agent can't edit them.
- A comment on a pull request of Factory only runs the agent of its docs site.
- `fumadocs feature factory` finds the module of your loader, like `loaders/source.ts`, instead of assuming `lib/source.ts`.
- The workflow of `fumadocs feature factory` runs the agent for every folder with `factory.config.ts`, so all docs sites of a monorepo share it.

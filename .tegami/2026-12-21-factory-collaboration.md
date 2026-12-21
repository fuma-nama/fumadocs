---
packages:
  '@fumadocs/factory': patch
  '@fumadocs/cli': patch
---

### Work on pull requests with Factory

- Comment `@fumadocs` on any pull request to update or review its docs.
- Ask for changes in a review, with one run for all of its comments.
- Get suggestions on pull requests from forks.
- Ask about closed issues and merged pull requests.
- Let Factory resolve the merge conflicts of its pull requests.
- Push to a pull request while Factory works on it.

### Set up Factory on more sites

- Set up Fumapress sites with `fumadocs feature factory`.
- Build the workspace packages that your site imports before a run.
- Detect the package manager from the closest lockfile, including Yarn 2 and later.

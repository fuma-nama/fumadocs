---
packages:
  '@fumadocs/factory': patch
---

### Keep more work of a run

- Keep resolved merge conflicts when the time of a run ends during the installation of packages.
- Leave out what an installation, a build or a check wrote when the time of a run interrupted it.
- Answers to questions no longer end with the title and summary of a pull request.
- Summaries no longer say that checks couldn't run when Factory runs them afterwards.

### Start on every mention

- The GitHub workflow no longer misses `@fumadocs` in emphasis, like `_@fumadocs please_`.

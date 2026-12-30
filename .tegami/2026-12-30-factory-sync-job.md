---
packages:
  '@fumadocs/factory': patch
---

### Updates for pushes are the job `sync`

- `jobs: { sync: false }` in `factory.config.ts` stops pushes from starting Factory.
- `--job sync` and the `job` input of the workflow start it by hand.
- The name `sync` is reserved, rename your own job if it has it.

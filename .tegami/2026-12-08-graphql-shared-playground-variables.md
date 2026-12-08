---
packages:
  '@fumadocs/graphql': patch
---

### Preserve shared GraphQL variables in the playground

- Clearing an input keeps its variable declaration when another selection or fragment still uses it.

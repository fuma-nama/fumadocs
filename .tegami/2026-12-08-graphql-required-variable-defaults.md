---
packages:
  '@fumadocs/graphql': patch
---

### Preserve GraphQL defaults needed for valid examples

- Generated GraphQL queries keep variable defaults when the query would be invalid without them.

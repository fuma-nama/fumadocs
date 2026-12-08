---
packages:
  '@fumadocs/graphql': patch
---

### Report GraphQL examples that rely on a variable default

- Loading examples fails with a clear error when only its default lets a nullable variable fill a non-null argument, instead of generating a query that servers reject.

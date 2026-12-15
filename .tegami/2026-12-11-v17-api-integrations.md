---
packages:
  'fumadocs-openapi': major
  '@fumadocs/asyncapi': minor
  '@fumadocs/graphql': minor
---

### Removed deprecated APIs

- Removed the standalone loader plugins: use `loaderPlugin()` of `createOpenAPI()`, `createAsyncAPI()` and `createGraphQL()`.
- Removed the `shiki` and `shikiOptions` options: use `highlighter`.
- OpenAPI: replaced `writeOnly`, `readOnly` and `FormValues` of the playground with `usePlayground().stf`.

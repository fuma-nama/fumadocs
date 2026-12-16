---
packages:
  'fumadocs-openapi': patch
  '@fumadocs/asyncapi': patch
  '@fumadocs/graphql': patch
  '@fumadocs/json-schema': patch
---

### Run API docs without Node.js modules

- The server of API docs starts on runtimes without Node.js modules, like Cloudflare Workers without `nodejs_compat`. Pass your schema as text, an object or a URL there, as files can't be read.

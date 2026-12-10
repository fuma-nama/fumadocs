---
packages:
  'fumadocs-mdx': patch
---

### Pages compile once on Turbopack

- Production builds on Turbopack compile a page once for its page and its route handlers, like search and `llms.txt`: about 10% less build time on a 300-page site.
- Its loader processes share the compiled pages of a build in `.source/cache`.
- A page from `experimentalBuildCache` reports the files it read to the bundler again, like included files.

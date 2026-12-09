---
packages:
  'fumadocs-mdx': patch
---

### Faster Next.js rebuilds with Turbopack

- A rebuild without content changes compiles no content, about 7 seconds from 17 on an 800-page site.
- Content compiles again after you upgrade a dependency of your app, like Fumadocs or a plugin in `source.config.ts`.
- Content compiles again after you edit a file that `source.config.ts` imports, without a restart of `next dev`.

---
packages:
  'fumadocs-mdx': patch
---

### Faster Next.js rebuilds with Turbopack

- A rebuild without content changes compiles no content, about 10 seconds from 36 on a 300-page site.
- Content compiles again after you upgrade a package that `source.config.ts` or a collection imports, like Fumadocs MDX or a Markdown plugin, or one of the packages it depends on.
- Content compiles again after you edit a file that `source.config.ts` or a collection imports, without a restart of `next dev`.
- A config that fails to load is reported in seconds on a large site, it took minutes.
- A config with a missing import loads once the file or package exists, without a restart of `next dev`.

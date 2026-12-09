---
packages:
  'fumadocs-mdx': patch
---

### Faster Next.js rebuilds with Turbopack

- A rebuild without content changes compiles no content, about 7 seconds from 17 on an 800-page site.
- Content compiles again after you upgrade `fumadocs-mdx`, `fumadocs-core`, or a package that `source.config.ts` imports.
- Content compiles again after you edit a file that `source.config.ts` imports, without a restart of `next dev`.
- Adding Turbopack rules to the Next.js config no longer slows down the next build. If your config has its own rules, delete `.next/cache` once after upgrading.

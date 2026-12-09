---
packages:
  'fumadocs-mdx': patch
---

### Faster Next.js builds with Turbopack

- Content files compile once per build, a third less CPU time for MDX on an 800-page site.
- A rebuild without content changes compiles nothing.
- Content compiles again after you upgrade Fumadocs, or edit a file that `source.config.ts` imports. After upgrading another MDX plugin, delete `.next/cache`.
- Adding Turbopack rules to the Next.js config no longer slows down the next build. If your config has its own rules, delete `.next/cache` once after upgrading.

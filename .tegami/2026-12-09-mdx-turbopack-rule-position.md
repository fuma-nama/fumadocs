---
packages:
  'fumadocs-mdx': patch
---

### Stable Turbopack rules in Next.js

- Adding a Turbopack rule to the Next.js config, or changing the order of its plugins, no longer makes the next build on an existing `.next/cache` take minutes.
- If the config had Turbopack rules before `createMDX()`, delete `.next/cache` once after upgrading.

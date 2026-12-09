---
packages:
  'fumadocs-mdx': patch
---

### Faster builds with Turbopack

- A content file compiles once per build instead of once per layer (pages, route handlers), in a third of Turbopack's loader processes instead of all of them. On an 800-page site, compiling MDX takes less than half the CPU time.
- Turbopack's file system cache now keeps compiled content between builds: a rebuild with no content changes compiles nothing. This holds when a plugin starts another process while compiling, like `lastModified` (Git) and Twoslash (TypeScript).
- Copying `process.env` as a whole in `source.config.ts` or an MDX plugin no longer makes content depend on every variable. Read a variable from `process.env` itself for content to compile again when it changes.
- Upgrading packages (a lockfile change) or editing `source.config.ts` and the modules it imports compiles content again. Linked packages don't, delete `.next/cache` after changing one.

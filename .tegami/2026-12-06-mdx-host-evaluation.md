---
packages:
  'fumadocs-mdx': major
---

### Code runs on your bundler, without esbuild

- Removed the `esbuild` dependency, about 10 MB of install size.
- `source.config.ts`, macro modules, meta files in code and frontmatter in code run through the bundler of your app, with its TypeScript, JSX and path aliases.
- Requires Node.js 22.15 or later.
- The Node.js loader needs `rolldown` installed.
- On Bun, meta files in code load in macro collections.
- Removed `getCompiledConfigPath()` of the core.

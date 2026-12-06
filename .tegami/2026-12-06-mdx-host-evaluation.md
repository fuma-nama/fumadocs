---
packages:
  'fumadocs-mdx': major
---

### Code runs on your bundler, without esbuild

- Removed the `esbuild` dependency, about 10 MB of install size.
- `source.config.ts`, macro modules, meta files in code and frontmatter in code run on your app's toolchain (Vite's module runner, Next.js's SWC, Bun, or Rolldown) with TypeScript, JSX and your tsconfig paths.
- Requires Node.js 22.15+ or 23.5+.
- The Node.js loader needs `rolldown` installed.
- On Bun, meta files in code load in macro collections.
- Removed the `getCompiledConfigPath()` method of `this.core` in plugins.

import { defineConfig } from 'tsdown';

export default defineConfig({
  dts: { sourcemap: false },
  fixedExtension: false,
  target: 'es2023',
  entry: ['./src/index.ts', './src/client/index.ts'],
  format: 'esm',
  deps: {
    onlyBundle: [],
    alwaysBundle: ['fumadocs-core/content/md/frontmatter'],
    neverBundle: ['mdx/types'],
  },
});

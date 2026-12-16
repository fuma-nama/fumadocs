import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts', 'src/agent.ts', 'src/platform.ts', 'src/github.ts', 'src/bin.ts'],
  format: 'esm',
  target: 'node22',
  fixedExtension: false,
  dts: {
    sourcemap: false,
  },
  deps: {
    onlyBundle: [
      /^@octokit\//,
      'before-after-hook',
      'bottleneck',
      'content-type',
      'json-with-bigint',
      'universal-user-agent',
    ],
  },
  exports: {
    enabled: true,
    bin: { 'fumadocs-factory': './src/bin.ts' },
    customExports: {
      './awf.json': './awf.json',
    },
  },
});

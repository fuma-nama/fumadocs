import { defineConfig } from 'tsdown';

const main = defineConfig({
  entry: [
    'src/index.ts',
    'src/agent.ts',
    'src/platform.ts',
    'src/github.ts',
    'src/cloud.ts',
    'src/plugins.ts',
    'src/bin.ts',
  ],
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

/** the publishing on its own, see `src/publish.ts` */
const publish = defineConfig({
  entry: ['src/publish.ts'],
  format: 'esm',
  target: 'node24',
  fixedExtension: false,
  dts: false,
  clean: false,
  deps: { alwaysBundle: [/.*/], onlyBundle: false },
});

export default [main, publish];

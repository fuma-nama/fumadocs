import { defineConfig } from 'tsdown';

export default defineConfig({
  dts: { sourcemap: false },
  fixedExtension: false,
  target: 'node22',
  format: 'esm',
  entry: ['src/{index,configuration}.ts'],
  deps: {
    onlyBundle: [],
  },
});

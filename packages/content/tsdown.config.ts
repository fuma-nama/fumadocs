import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['./src/{index,runtime}.ts'],
  format: 'esm',
  dts: { sourcemap: false },
  fixedExtension: false,
  target: 'es2023',
  deps: {
    onlyBundle: [],
  },
  exports: {
    enabled: true,
  },
});

import { defineConfig } from 'tsdown';

export default defineConfig({
  dts: {
    sourcemap: false,
  },
  fixedExtension: false,
  target: 'es2023',
  format: 'esm',
  entry: [
    'src/index.ts',
    'src/island.tsx',
    'src/loaders.ts',
    'src/source.ts',
    'src/navigation.ts',
    'src/mdx-runtime.ts',
    'src/vite.ts',
  ],
  // imported by the generated code
  exports: { enabled: true, exclude: ['./island', './navigation', './mdx-runtime'] },
  deps: {
    onlyBundle: [],
    neverBundle: [/^astro:/, /^virtual:/],
  },
});

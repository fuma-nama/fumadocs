import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: [
    './src/{index,press}.ts',
    './src/{config,next,vite,bun,rolldown,macro}/index.ts',
    './src/webpack/{mdx,meta,macro}.ts',
    './src/node/{index,_loader}.ts',
    './src/runtime/{macro,macro.browser}.ts',
  ],
  format: 'esm',
  dts: {
    sourcemap: false,
  },
  target: 'es2023',
  platform: 'neutral',
  exports: true,
  deps: {
    onlyBundle: ['@fumadocs/vite'],
    neverBundle: ['webpack', 'bun', /^node:/],
  },
});

import fs from 'node:fs/promises';
import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: [
    './src/{index,config}.ts',
    './src/registry/installer.ts',
    './src/{codemod,project}/index.ts',
    './src/features/*.ts',
    './src/features/docs/index.ts',
  ],
  format: 'esm',
  dts: { sourcemap: false },
  fixedExtension: false,
  target: 'node22',
  copy: 'schema.json',
  loader: { '.md': 'text' },
  plugins: [
    {
      name: 'raw',
      async load(id) {
        if (id.endsWith('?raw'))
          return `export default ${JSON.stringify(await fs.readFile(id.slice(0, -4), 'utf-8'))}`;
      },
    },
  ],
  deps: {
    onlyBundle: [
      'fuma-cli',
      '@babel/parser',
      '@babel/types',
      'magic-string',
      '@jridgewell/sourcemap-codec',
      'package-manager-detector',
    ],
  },
  exports: {
    enabled: true,
    exclude: ['./index'],
  },
});

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    {
      // the `binary` loader of tsdown
      name: 'binary',
      enforce: 'pre',
      load(id) {
        if (!id.endsWith('.wasm')) return;
        const base64 = readFileSync(id, 'base64');
        return `export default new Uint8Array(Buffer.from('${base64}', 'base64'));`;
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
  },
});

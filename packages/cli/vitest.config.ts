import path from 'node:path';
import { defineProject } from 'vitest/config';

export default defineProject({
  plugins: [
    {
      name: 'guides',
      transform(code, id) {
        if (id.endsWith('.md')) return `export default ${JSON.stringify(code)}`;
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
});

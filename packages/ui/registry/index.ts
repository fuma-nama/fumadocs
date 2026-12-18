import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import type { Registry } from 'fuma-cli/compiler';
import { createUIRegistry } from '../../shared/registry.ts';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');

export const registry: Registry = createUIRegistry({
  name: 'fumadocs/base-ui',
  dir,
  dependencies: {
    'fumadocs-core': null,
    'fumadocs-ui': null,
    react: null,
  },
  components: {
    'layouts/spacious': {
      unlisted: true,
      entry: ['layouts/spacious/index.tsx', 'layouts/spacious/page/index.tsx'],
    },
  },
});

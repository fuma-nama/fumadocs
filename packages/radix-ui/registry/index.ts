import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import type { Registry } from 'fuma-cli/compiler';
import { createUIRegistry } from '../../shared/registry.ts';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');

export const registry: Registry = createUIRegistry({
  name: 'fumadocs/radix-ui',
  dir,
  dependencies: {
    'fumadocs-core': null,
    '@fumadocs/radix-ui': null,
    'fumadocs-ui': 'npm:@fumadocs/radix-ui',
    react: null,
  },
});

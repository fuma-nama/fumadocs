import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { loadConfig } from '@/config/load-from-file';
import { createCore } from '@/core';
import { createRolldownEvaluator } from '@/rolldown/evaluate';

const baseDir = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(baseDir, 'fixtures/load-config');

beforeAll(async () => {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, 'source.config.ts'),
    `const compiler: string = 'mdx';
export default { compiler };
`,
  );
});

afterAll(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

test('load existing config file', async () => {
  const core = createCore({
    environment: 'test',
    configPath: path.join(dir, 'source.config.ts'),
    outDir: path.join(dir, '.out'),
    evaluate: createRolldownEvaluator(dir),
  });

  const { config, fromFile } = await loadConfig(core);
  expect(config).toBeDefined();
  expect(fromFile).toBe(true);
  expect(config?.global.compiler).toBe('mdx');
});

test('fallback to empty config when file is missing', async () => {
  const core = createCore({
    environment: 'test',
    configPath: path.join(dir, 'missing.config.ts'),
    outDir: path.join(dir, '.out-missing'),
  });

  const { config, fromFile } = await loadConfig(core);
  expect(fromFile).toBe(false);
  expect(config.collections.size).toBe(0);
  expect(config.global.compiler).toBeUndefined();
});

import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { defineDocs } from '@/config';
import { buildConfig } from '@/config/build';
import jsonSchema from '@/plugins/json-schema';

test('json schema: `insert` only writes into JSON meta files', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-json-schema-'));
  const config = buildConfig({ docs: defineDocs({ dir }) }, dir);
  const core = {
    outDir: path.join(dir, '.source'),
    getCollections: () => [...config.collections.values()],
  };
  const watcher = new EventEmitter();
  await jsonSchema({ insert: true }).configureServer!.call(
    { core } as never,
    {
      watcher,
    } as never,
  );

  const files = ['meta.json', 'meta.ts', 'meta.yaml'].map((name) => path.join(dir, name));
  for (const file of files) {
    await fs.writeFile(file, '');
    // `emit()` doesn't wait for async listeners
    await Promise.all(watcher.listeners('add').map((listener) => listener(file)));
  }
  const [json, ts, yaml] = await Promise.all(files.map((file) => fs.readFile(file, 'utf-8')));
  await fs.rm(dir, { recursive: true });

  expect(JSON.parse(json)).toEqual({ $schema: '.source/json-schema/docs.meta.json' });
  expect(ts).toBe('');
  expect(yaml).toBe('');
});

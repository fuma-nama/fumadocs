import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { x } from 'tinyexec';
import { loadConfig } from '@/config/load-from-file';
import { createCore } from '@/core';
import { createRolldownEvaluator } from '@/rolldown/evaluate';
import { createStandaloneConfigLoader } from '@/loaders/config';
import { withEnvCopy } from '@/utils/env';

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

  const config = await loadConfig(core);
  expect(config.compiler).toBe('mdx');
});

test('fallback to empty config when file is missing', async () => {
  const core = createCore({
    environment: 'test',
    configPath: path.join(dir, 'missing.config.ts'),
    outDir: path.join(dir, '.out-missing'),
  });

  expect(await loadConfig(core)).toEqual({});
});

test('in dev mode, load the config again when a file it was loaded from changes', async () => {
  const configPath = path.join(dir, 'imports.config.ts');
  const imported = path.join(await fs.realpath(dir), 'compiler.ts');
  await fs.writeFile(imported, `export const compiler = 'mdx';`);
  await fs.writeFile(
    configPath,
    `import { compiler } from './compiler';\nexport default { compiler };`,
  );
  // a file modified while the config loads may have been read before the change
  const earlier = new Date(Date.now() - 2000);
  for (const file of [imported, configPath]) await fs.utimes(file, earlier, earlier);
  const core = createCore({
    environment: 'test',
    configPath,
    outDir: path.join(dir, '.out-imports'),
    evaluate: createRolldownEvaluator(dir),
  });
  const loader = createStandaloneConfigLoader({ core, mode: 'dev' });

  expect((await loader.getCore()).getConfig().compiler).toBe('mdx');
  expect(loader.getInputs?.()).toContain(imported);
  const store = core.cache;
  await loader.getCore();
  expect(core.cache).toBe(store);

  await fs.writeFile(imported, `export const compiler = 'satteri';`);
  expect((await loader.getCore()).getConfig().compiler).toBe('satteri');

  // a config that fails loads again when the file is fixed
  await fs.writeFile(imported, `export const compiler = ;`);
  await expect(loader.getCore()).rejects.toThrow();
  expect(loader.getInputs?.()).toContain(imported);
  await fs.writeFile(imported, `export const compiler = 'mdx';`);
  expect((await loader.getCore()).getConfig().compiler).toBe('mdx');
});

test('a config that fails loads again when one of the files that ran is fixed', async () => {
  const configPath = path.join(dir, 'source.config.ts');
  const imported = path.join(dir, 'failing.ts');
  await fs.writeFile(imported, '');
  const before = new Date(Date.now() - 2000);
  await fs.utimes(imported, before, before);
  let failing = true;
  const core = createCore({
    environment: 'test',
    configPath,
    outDir: path.join(dir, '.out-failing'),
    async evaluate() {
      const inputs = [configPath, imported];
      if (failing) throw Object.assign(new Error('failing'), { inputs });
      return { exports: { default: { compiler: 'mdx' } }, inputs };
    },
  });
  const loader = createStandaloneConfigLoader({ core, mode: 'dev' });

  await expect(loader.getCore()).rejects.toThrow('failing');
  expect(loader.getInputs?.()).toContain(imported);
  failing = false;
  await expect(loader.getCore()).rejects.toThrow('failing');
  await fs.writeFile(imported, 'fixed');
  expect((await loader.getCore()).getConfig().compiler).toBe('mdx');
});

test('a process that starts in `withEnvCopy()` is not a read of the environment', async () => {
  vi.stubEnv('FUMADOCS_TEST', 'value');
  const env = process.env;
  const read = new Set<string | symbol>();
  // like the one of Turbopack in its loader processes
  process.env = new Proxy(env, {
    get(target, name) {
      read.add(name);
      return Reflect.get(target, name);
    },
  });

  try {
    const out = await withEnvCopy(() => x(process.execPath, ['-p', 'process.env.FUMADOCS_TEST']));
    expect(out.stdout.trim()).toBe('value');
    expect(read.size).toBe(0);

    await x(process.execPath, ['-v']);
    expect(read.size).toBeGreaterThan(1);
  } finally {
    process.env = env;
    vi.unstubAllEnvs();
  }
});

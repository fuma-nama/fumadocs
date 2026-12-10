import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { x } from 'tinyexec';
import { loadConfig } from '@/config/load-from-file';
import { createCore } from '@/core';
import { createRolldownEvaluator } from '@/rolldown/evaluate';
import { createStandaloneConfigLoader } from '@/loaders/config';
import { copyEnv } from '@/utils/env';
import { toWebpack, type Loader } from '@/loaders/adapter';
import type { LoaderContext } from 'webpack';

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

test('in dev mode, the config loads again when a file it ran changes', async () => {
  const configPath = path.join(dir, 'imports.config.ts');
  const imported = path.join(dir, 'compiler.ts');
  // modified before the run that reads it, not during
  const write = async (file: string, code: string) => {
    await fs.writeFile(file, code);
    const time = new Date(Date.now() - 2000);
    await fs.utimes(file, time, time);
  };
  await write(imported, `export const compiler = 'mdx';`);
  await write(configPath, `import { compiler } from './compiler';\nexport default { compiler };`);
  let runs = 0;
  const evaluate = createRolldownEvaluator(dir);
  const loader = createStandaloneConfigLoader({
    mode: 'dev',
    core: createCore({
      environment: 'test',
      configPath,
      outDir: path.join(dir, '.out-imports'),
      evaluate: (...args) => (runs++, evaluate(...args)),
    }),
  });
  const files = new Set<string>();
  const load = () => loader.getCore({ addDependency: (file) => files.add(file) });

  expect((await load()).getConfig().compiler).toBe('mdx');
  expect(files).toContain(imported);
  await load();
  expect(runs).toBe(1);

  await fs.writeFile(imported, '');
  files.clear();
  await expect(load()).rejects.toThrow('Missing export');
  expect(files).toContain(imported);

  await fs.writeFile(imported, `export const compiler = 'satteri';`);
  expect((await load()).getConfig().compiler).toBe('satteri');
});

test('in dev mode, a config that failed loads again: the fix may be a new file', async () => {
  const configPath = path.join(dir, 'late.config.ts');
  await fs.writeFile(configPath, `export { default } from './late';`);
  const loader = createStandaloneConfigLoader({
    mode: 'dev',
    core: createCore({
      environment: 'test',
      configPath,
      outDir: path.join(dir, '.out-late'),
      evaluate: createRolldownEvaluator(dir),
    }),
  });
  const load = () => loader.getCore({ addDependency() {} });

  await fs.rm(path.join(dir, 'late.ts'), { force: true });
  await expect(load()).rejects.toThrow('./late');
  await fs.writeFile(path.join(dir, 'late.ts'), `export default { compiler: 'mdx' };`);
  expect((await load()).getConfig().compiler).toBe('mdx');
});

/** the variables read during `fn`, tracked like Turbopack does in its loader processes */
async function readEnv(fn: () => Promise<void>): Promise<Set<string | symbol>> {
  const env = process.env;
  const read = new Set<string | symbol>();
  process.env = new Proxy(env, {
    get(target, name) {
      read.add(name);
      return Reflect.get(target, name);
    },
  });

  try {
    await fn();
    return read;
  } finally {
    process.env = env;
  }
}

test('a process that starts on `copyEnv()` reads no variable of the environment', async () => {
  vi.stubEnv('FUMADOCS_TEST', 'value');
  const read = await readEnv(async () => {
    const out = await x(process.execPath, ['-p', 'process.env.FUMADOCS_TEST'], {
      inheritEnv: false,
      nodeOptions: { env: copyEnv() },
    });
    expect(out.stdout.trim()).toBe('value');
  });

  vi.unstubAllEnvs();
  // Node.js hands its coverage directory to every process
  expect(Array.from(read)).toEqual(['NODE_V8_COVERAGE']);
});

test('a loader ends once the bundler resolved its imports, a failure is reported as an error', async () => {
  const emitError = vi.fn();
  const callback = vi.fn();
  const context: Partial<LoaderContext<unknown>> = {
    resourcePath: 'page.mdx',
    resourceQuery: '',
    emitError,
    resolve: vi.fn((_context, _request, resolved) => {
      setTimeout(() => {
        expect(callback).toHaveBeenCalledOnce();
        resolved(new Error('not found'));
      });
    }),
  };
  const run = (load: Loader['load']) =>
    toWebpack({ load }).call(context as LoaderContext<unknown>, 'source', callback);

  await run(() => null);
  expect(callback).toHaveBeenLastCalledWith(undefined, 'source');

  const error = new Error('failed');
  await run(({ compiler }) => {
    compiler.addUnresolved?.('/app', './missing');
    throw error;
  });
  expect(context.resolve).toHaveBeenCalledExactlyOnceWith(
    '/app',
    './missing',
    expect.any(Function),
  );
  expect(emitError).toHaveBeenCalledExactlyOnceWith(error);
  expect(callback).toHaveBeenLastCalledWith(
    undefined,
    'throw new Error("failed");',
    expect.anything(),
  );
});

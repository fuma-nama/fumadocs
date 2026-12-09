import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { Loader, LoaderInput } from '@/loaders/adapter';
import { runsVariable, serveRuns } from '@/next/runs';
import { share, trackEnv } from '@/webpack/share';

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

/** the URL of the runs of this process */
let runs: string;
beforeAll(async () => {
  serveRuns();
  expect(process.env[runsVariable]).toBeUndefined();

  vi.stubEnv('TURBOPACK', '1');
  serveRuns();
  runs = await vi.waitFor(() => {
    const url = process.env[runsVariable];
    if (!url) throw new Error('not listening');
    return url;
  });
});

/** two processes of a pool, with the file that their loader reads */
async function pool(url = runs) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-share-'));
  dirs.push(dir);
  const dep = path.join(dir, 'dep.txt');
  await fs.writeFile(dep, 'one');
  await fs.utimes(dep, new Date(0), new Date(0));

  const load = vi.fn<Loader['load']>(async (input) => {
    input.compiler.addDependency(dep);
    await sleep(20);
    return { code: `${await input.getSource()}:${await fs.readFile(dep, 'utf8')}` };
  });
  const processes = [0, 1].map(() => share({ load }, url, new Set(['SHARED_VARIABLE'])));
  const run = async (loader: Loader, source = 'source') => {
    const deps: string[] = [];
    const input: LoaderInput = {
      filePath: path.join(dir, 'page.mdx'),
      query: {},
      development: false,
      getSource: () => source,
      compiler: { addDependency: (file) => void deps.push(file) },
    };
    return { out: await loader.load(input), deps };
  };

  return { dep, load, processes, run };
}

test('processes compile a file once', async () => {
  const { dep, load, processes, run } = await pool();
  const runs = await Promise.all(processes.map((loader) => run(loader)));

  expect(load).toHaveBeenCalledTimes(1);
  for (const { out, deps } of runs) {
    expect(out).toEqual({ code: 'source:one' });
    expect(deps).toEqual([dep]);
  }
});

test('a file compiles again when its source or a file it read changes', async () => {
  const { dep, load, processes, run } = await pool();
  await run(processes[0]);

  expect((await run(processes[1], 'changed')).out).toEqual({ code: 'changed:one' });
  await fs.writeFile(dep, 'two');
  await fs.utimes(dep, new Date(1000), new Date(1000));
  expect((await run(processes[0], 'changed')).out).toEqual({ code: 'changed:two' });
  expect(load).toHaveBeenCalledTimes(3);
});

test('processes compile on their own when a run failed or nothing serves the runs', async () => {
  const failing = await pool();
  failing.load.mockRejectedValueOnce(new Error('failed'));
  const [failed, compiled] = await Promise.allSettled(
    failing.processes.map((loader) => failing.run(loader)),
  );
  expect(failed.status).toBe('rejected');
  expect(compiled).toMatchObject({ value: { out: { code: 'source:one' } } });

  const alone = await pool('http://127.0.0.1:1/none/');
  await Promise.all(alone.processes.map((loader) => alone.run(loader)));
  expect(alone.load).toHaveBeenCalledTimes(2);
});

test('a copy of the environment is not a read of its variables', () => {
  const original = process.env;
  try {
    const env = trackEnv();
    expect({ ...process.env }).toEqual({ ...original });
    expect(env.size).toBe(0);

    void process.env.PATH;
    expect(Array.from(env)).toEqual(['PATH']);
  } finally {
    process.env = original;
  }
});

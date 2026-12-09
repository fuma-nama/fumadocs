import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { isMainThread } from 'node:worker_threads';
import type { Loader, LoaderOutput } from '@/loaders/adapter';
import { mtime, stamp } from '@/loaders/mdx/code';

/** A run of the loader that a process leaves for the others. */
interface Run {
  /** the hash of the source */
  source: string;
  out: LoaderOutput | null;
  /** the files it read, with their modification times */
  deps: [string, number][];
  /** the environment variables its process read, the output of a loader of Turbopack depends on them */
  env: string[];
}

/**
 * Turbopack runs loaders in a pool of processes and loads a content file once per layer (like pages and route
 * handlers), mostly in different processes. The first process to load a file leaves its run in a directory of the
 * build, the others read it.
 *
 * @param env - from `trackEnv()`
 */
export function share(loader: Loader, outDir: string, env: Set<string>): Loader {
  const root = path.join(outDir, 'turbopack');
  // of the bundler, the parent of the pool
  const dir = path.join(root, String(isMainThread ? process.ppid : process.pid));
  fs.mkdirSync(dir, { recursive: true });
  for (const name of fs.readdirSync(root)) {
    // of a bundler that exited
    if (!alive(Number(name))) fs.rmSync(path.join(root, name), { recursive: true, force: true });
  }

  return {
    async load(input) {
      const { filePath, query, development, importsOnly, compiler } = input;
      const value = await input.getSource();
      const source = hash(value);
      const file = path.join(
        dir,
        hash(JSON.stringify([filePath, query, development, importsOnly])),
      );
      const lock = `${file}.lock`;

      for (;;) {
        const locked = tryLock(lock);
        try {
          const run = read(file);
          if (run?.source === source && run.deps.every(([dep, time]) => mtime(dep) === time)) {
            for (const [dep] of run.deps) compiler.addDependency(dep);
            // the output of this process depends on them too
            for (const name of run.env) void process.env[name];
            return run.out;
          }

          if (locked) {
            const deps = new Set<string>();
            const started = Date.now();
            const out = await loader.load({
              ...input,
              getSource: () => value,
              compiler: {
                addDependency(dep) {
                  deps.add(dep);
                  compiler.addDependency(dep);
                },
              },
            });
            const run: Run = { source, out, deps: stamp(deps, started), env: Array.from(env) };
            fs.writeFileSync(file, JSON.stringify(run));
            return out;
          }
        } finally {
          if (locked) fs.rmSync(lock, { force: true });
        }

        // another process compiles it
        await sleep(10);
      }
    },
  };
}

function read(file: string): Run | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    // none yet, or a process is writing it
  }
}

/** Take the lock of a run, the lock of a process that exited is free. */
function tryLock(lock: string): boolean {
  try {
    fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
    return true;
  } catch {
    try {
      const pid = Number(fs.readFileSync(lock, 'utf8'));
      if (pid && !alive(pid)) fs.rmSync(lock, { force: true });
    } catch {
      // released
    }
    return false;
  }
}

function alive(pid: number): boolean {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
}

function hash(value: string): string {
  return createHash('sha1').update(value).digest('hex');
}

/**
 * The variables that this process reads from now on. A copy of every variable, like the one a child process gets,
 * reads them in the order of their names. It is not a read of each: Next.js changes one of them on every build, and
 * files that depend on it compile on every build.
 */
export function trackEnv(): Set<string> {
  const env = new Set<string>();
  let copy: (string | symbol)[] | undefined;
  let copied = 0;

  /** The copy stopped before the last variable: these were reads. */
  function endCopy() {
    if (!copy) return;
    const names = copy.slice(0, copied);
    copy = undefined;
    for (const name of names) Reflect.get(process.env, name);
  }

  process.env = new Proxy(process.env, {
    ownKeys(target) {
      endCopy();
      copied = 0;
      queueMicrotask(endCopy);
      return (copy = Reflect.ownKeys(target));
    },
    get(target, name, receiver) {
      if (copy?.[copied] === name) {
        if (++copied === copy.length) copy = undefined;
        // not through the getter of Turbopack, which takes the variable as read
        return Reflect.getOwnPropertyDescriptor(target, name)?.value;
      }

      endCopy();
      if (typeof name === 'string') env.add(name);
      return Reflect.get(target, name, receiver);
    },
  });
  return env;
}

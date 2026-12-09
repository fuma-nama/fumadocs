import { createHash } from 'node:crypto';
import http from 'node:http';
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
 * Compile a file once for the processes of Turbopack, see `serveRuns()`.
 *
 * @param runs - the URL of the runs, loaders compile on their own when nothing answers
 * @param env - from `trackEnv()`
 */
export function share(loader: Loader, runs: string, env: Set<string>): Loader {
  function request(method: 'GET' | 'PUT', key: string, body?: string): Promise<string> {
    return new Promise((resolve) => {
      const req = http.request(runs + key, { method }, (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve(data));
      });
      req.on('error', () => resolve(''));
      // of a process that exited before its run
      req.setTimeout(10_000, () => req.destroy());
      req.end(body);
    });
  }

  return {
    async load(input) {
      const { filePath, query, development, importsOnly, compiler } = input;
      const value = await input.getSource();
      const source = hash(value);
      const key = hash(JSON.stringify([filePath, query, development, importsOnly]));

      const shared = await request('GET', key);
      if (shared) {
        const run: Run = JSON.parse(shared);
        if (run.source === source && run.deps.every(([dep, time]) => mtime(dep) === time)) {
          for (const [dep] of run.deps) compiler.addDependency(dep);
          // the output of this process depends on them too
          for (const name of run.env) void process.env[name];
          return run.out;
        }
      }

      let run: Run | undefined;
      try {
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
        run = { source, out, deps: stamp(deps, started), env: Array.from(env) };
        return out;
      } finally {
        // not awaited: an answer costs this process a turn on a machine where every core is busy
        void request('PUT', key, run && JSON.stringify(run));
      }
    },
  };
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

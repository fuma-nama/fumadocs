import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { isMainThread } from 'node:worker_threads';
import type { LoaderDefinitionFunction } from 'webpack';
import { toWebpack } from '@/loaders/adapter';
import type { NextEvaluatorOptions } from '@/next/evaluate';
import type { Request, Response } from '@/webpack/host';

export interface WebpackLoaderOptions extends NextEvaluatorOptions {
  type: 'webpack' | 'turbopack';
  /** absolute path */
  configPath: string;
  /** absolute path */
  outDir: string;
  isDev: boolean;

  /**
   * whether the macro API (`fumadocs-mdx/macro`) is enabled
   */
  macro?: boolean;

  /** changes with the installed packages */
  packages?: string;
}

interface HostResponse extends Response {
  /** the environment variables the host read, since its last response */
  env: string[];
}

type Handler = (request: Request) => Promise<Response>;
type Message<T> = T & { id: number };

const disconnected = new Error('the host of the loader exited');

/**
 * Turbopack runs loaders in a pool of processes, as many as the CPU has cores, and loads a content file once per
 * layer (like pages and route handlers). A compiler is slow until its code and grammars are warm, and a process
 * keeps hundreds of megabytes for it. So a few processes of the pool, the hosts, compile for all the others: a file
 * always goes to the same host, which compiles it once.
 */
function connect(options: WebpackLoaderOptions): Handler {
  // the output of a loader of Turbopack depends on the variables its process read, a host sends its own
  const env = trackEnv();
  const dir = socketDir();
  // every process compiles
  if (!dir) return compile(options);

  const slots = Math.ceil(os.availableParallelism() / 3);
  const id = createHash('sha1')
    .update(
      JSON.stringify([
        import.meta.url,
        process.cwd(),
        // the bundler that owns the pool, a host must not outlive its build
        isMainThread ? process.ppid : process.pid,
        options,
      ]),
    )
    .digest('hex')
    .slice(0, 16);
  const hosts: (Promise<Handler> | undefined)[] = [];
  let local: Handler | undefined;
  let hosting = false;

  /** Connect to the host of a slot, or become it. */
  async function join(slot: number): Promise<Handler> {
    const address = path.join(dir!, `${id}-${slot}`);
    const lock = `${address}.lock`;

    for (let attempt = 0; attempt < 100; attempt++) {
      const socket = await dial(address);
      if (socket) return remote(socket);

      // a host leaves the other slots to the other processes, unless it is the only one
      if (!hosting || attempt >= 5) {
        try {
          // one process at a time, to replace a host that exited without removing its socket
          fs.mkdirSync(lock);
        } catch {
          await sleep(20);
          continue;
        }

        // before it listens, for the slots it joins meanwhile
        hosting = true;
        try {
          const socket = await dial(address);
          if (socket) return remote(socket);
          fs.rmSync(address, { force: true });
          await listen(address, (local ??= compile(options)), env);
          process.once('exit', () => fs.rmSync(address, { force: true }));
          return local;
        } catch {
          break;
        } finally {
          fs.rmdirSync(lock);
        }
      }

      await sleep(20);
    }

    // without sockets, every process compiles
    return (local ??= compile(options));
  }

  return async (request) => {
    let slot = 0;
    for (let i = 0; i < request.input.filePath.length; i++)
      slot = (slot * 31 + request.input.filePath.charCodeAt(i)) >>> 0;
    slot %= slots;

    for (;;) {
      const host = (hosts[slot] ??= join(slot));
      try {
        const handle = await host;
        return await handle(request);
      } catch (error) {
        if (error !== disconnected) throw error;
        if (hosts[slot] === host) hosts[slot] = undefined;
      }
    }
  };
}

/**
 * The variables that this process reads from now on. A copy of every variable, like the one a child process gets,
 * reads them in the order of their names. It is not a read of each: Next.js changes one of them on every build, and
 * files that depend on it compile on every build.
 */
function trackEnv(): Set<string> {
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

/**
 * The directory of the sockets, which only this user can write to: the process behind a socket of another user
 * could answer with its own code. Named pipes of Windows are open to every user, it has no hosts.
 */
function socketDir(): string | undefined {
  const uid = process.getuid?.();
  if (uid === undefined) return;

  const dir = path.join(os.tmpdir(), `fumadocs-mdx-${uid}`);
  try {
    fs.mkdirSync(dir, { mode: 0o700, recursive: true });
    const stat = fs.lstatSync(dir);
    if (stat.isDirectory() && stat.uid === uid && (stat.mode & 0o022) === 0) return dir;
  } catch {
    // no hosts
  }
}

/** Compile in this process. */
function compile(options: WebpackLoaderOptions): Handler {
  const handler = import('@/webpack/host').then((mod) => mod.createHandler(options));
  return (request) =>
    handler.then(
      (handle) => handle(request),
      ({ message, stack }: Error) => ({ error: { message, stack }, deps: [] }),
    );
}

function dial(address: string): Promise<net.Socket | undefined> {
  return new Promise((resolve) => {
    const socket = net.connect(address);
    socket.once('connect', () => resolve(socket));
    socket.on('error', () => resolve(undefined));
  });
}

function listen(address: string, handler: Handler, env: Set<string>): Promise<void> {
  return new Promise((resolve, reject) => {
    const server = net.createServer((socket) => {
      // the variables that this peer has
      let sent = 0;
      // the work of the bundler keeps the process alive, not its peers
      socket.unref();
      socket.on('error', () => {});
      const send = channel<Message<Request>, Message<HostResponse>>(
        socket,
        ({ id, ...request }) =>
          void handler(request).then((response) => {
            const names = Array.from(env);
            send({ id, ...response, env: names.slice(sent) });
            sent = names.length;
          }),
      );
    });

    server.unref();
    server.once('error', reject);
    server.listen(address, resolve);
  });
}

function remote(socket: net.Socket): Handler {
  const calls = new Map<number, PromiseWithResolvers<Response>>();
  let count = 0;
  const send = channel<Message<HostResponse>, Message<Request>>(
    socket,
    ({ id, env, ...response }) => {
      // read by this process too
      for (const name of env) Reflect.get(process.env, name);
      calls.get(id)?.resolve(response);
      calls.delete(id);
    },
  );

  // the work of the bundler keeps the process alive, not its host
  socket.unref();
  socket.on('close', () => {
    for (const call of calls.values()) call.reject(disconnected);
  });

  return async (request) => {
    if (socket.destroyed) throw disconnected;
    const call = Promise.withResolvers<Response>();
    calls.set(count, call);
    send({ id: count++, ...request });
    return call.promise;
  };
}

/** Messages as lines of JSON. */
function channel<In, Out>(socket: net.Socket, receive: (message: In) => void) {
  let buffer = '';
  socket.setEncoding('utf8');
  socket.on('data', (chunk: string) => {
    let start = 0;
    for (let end = chunk.indexOf('\n'); end !== -1; end = chunk.indexOf('\n', start)) {
      receive(JSON.parse(buffer + chunk.slice(start, end)));
      buffer = '';
      start = end + 1;
    }
    buffer += chunk.slice(start);
  });

  return (message: Out) => void socket.write(JSON.stringify(message) + '\n');
}

/** of this process, a bundler has one set of options */
let handler: Handler | undefined;

/** The loader of content files for Webpack and Turbopack. */
export const mdxLoader: LoaderDefinitionFunction<WebpackLoaderOptions> = function (source) {
  const callback = this.async();
  const options = this.getOptions();
  // only Turbopack has a pool
  const handle = (handler ??= options.type === 'turbopack' ? connect(options) : compile(options));
  this.cacheable(true);

  void toWebpack({
    async load({ filePath, query, development, compiler }) {
      const { out, error, deps } = await handle({
        source,
        input: { filePath, query, development },
      });
      for (const file of deps) compiler.addDependency(file);
      if (error) throw Object.assign(new Error(error.message), { stack: error.stack });
      return out ?? null;
    },
  }).call(this, source, callback);
};

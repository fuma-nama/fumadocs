import { rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

/** Where the process `pid` serves its runs. */
export function runsAddress(pid: number): string {
  return process.platform === 'win32'
    ? `\\\\.\\pipe\\fumadocs-mdx-${pid}`
    : path.join(os.tmpdir(), `fumadocs-mdx-${pid}.sock`);
}

/**
 * Turbopack runs loaders in a pool of processes and loads a content file once per layer (like pages and route
 * handlers), mostly in different processes. This process, their parent, keeps the run of each file in memory: the
 * first to ask for one compiles it, the others wait for it.
 *
 * - `GET /key`: the run, empty for the caller to compile it.
 * - `PUT /key`: the run of the caller, empty when it failed.
 */
export function serveRuns(address: string): http.Server {
  /** a run, or the responses that wait for it */
  const runs = new Map<string, string | http.ServerResponse[]>();
  const server = http.createServer((req, res) => {
    const key = req.url!;
    if (req.method === 'PUT') {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const waiting = runs.get(key);
        if (body) runs.set(key, body);
        else runs.delete(key);
        if (typeof waiting === 'object') for (const other of waiting) other.end(body);
        res.end();
      });
      return;
    }

    const run = runs.get(key);
    if (typeof run === 'string') res.end(run);
    else if (run) run.push(res);
    else {
      runs.set(key, []);
      res.end();
    }
  });

  // a pipe of Windows is not a file
  const remove = () => process.platform === 'win32' || rmSync(address, { force: true });
  // of a process that had the same id
  remove();
  process.once('exit', remove);
  // without it, loaders compile on their own
  server.on('error', () => {});
  return server.listen(address).unref();
}

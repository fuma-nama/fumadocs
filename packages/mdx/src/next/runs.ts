import { randomUUID } from 'node:crypto';
import http from 'node:http';

/** The variable that has the URL of the runs, for the processes that this one starts. */
export const runsVariable = 'FUMADOCS_MDX_RUNS';

/**
 * Turbopack runs loaders in a pool of processes and loads a content file once per layer (like pages and route
 * handlers), mostly in different processes. The first process to load the Next.js config keeps the run of each file
 * in memory for them: the first loader to ask for one compiles it, the others wait for it.
 *
 * - `GET /key`: the run, empty for the caller to compile it.
 * - `PUT /key`: the run of the caller, empty when it failed.
 */
export function serveRuns(): void {
  // Next.js sets it before it loads the config. A process started by one that serves has the URL
  if (!process.env.TURBOPACK || process.env[runsVariable]) return;
  /** a run, or the responses that wait for it */
  const runs = new Map<string, string | http.ServerResponse[]>();
  // other programs of the machine can reach the port
  const secret = `/${randomUUID()}/`;
  const server = http.createServer((req, res) => {
    const key = req.url!;
    if (!key.startsWith(secret)) return void res.destroy();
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

  // without it, loaders compile on their own
  server.on('error', () => {});
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address() as { port: number };
    process.env[runsVariable] = `http://127.0.0.1:${port}${secret}`;
  });
  server.unref();
}

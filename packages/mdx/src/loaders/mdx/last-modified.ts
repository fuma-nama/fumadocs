import path from 'node:path';
import { x } from 'tinyexec';
import type { DocCollectionItem } from '@/macro/eval';
import { withEnvCopy } from '@/utils/env';

// content dir -> file -> time
const cache = new Map<string, Promise<Map<string, Date>>>();

/**
 * The last modified time of a document from Git, for collections with the `lastModified` option.
 *
 * @returns `undefined` when the collection didn't opt in, or the date is unknown.
 */
export async function resolveLastModified(
  collection: DocCollectionItem | undefined,
  filePath: string,
): Promise<Date | undefined> {
  if (!collection?.lastModified) return;

  const timestamps = await getGitTimestamps(collection.cwd, collection.dir);
  return timestamps.get(path.resolve(collection.cwd, filePath));
}

function getGitTimestamps(cwd: string, dir: string): Promise<Map<string, Date>> {
  const cached = cache.get(dir);
  if (cached) return cached;

  const promise = (async () => {
    const timestamps = new Map<string, Date>();
    const git = (args: string[]) => withEnvCopy(() => x('git', args, { nodeOptions: { cwd } }));
    // `--name-only` paths are relative to the repository root, not `cwd`
    const root = await git(['rev-parse', '--show-toplevel']);
    if (root.exitCode !== 0) return timestamps;

    // scope to the content dir: only its files are looked up, and an
    // unscoped log buffers the repo's entire history per process
    const out = await git([
      '-c',
      'core.quotepath=off',
      'log',
      '--format=commit:%aI',
      '--name-only',
      '--',
      dir,
    ]);
    if (out.exitCode !== 0) return timestamps;

    // newest first: keep the first date seen for each file
    let date: Date | undefined;
    for (const line of out.stdout.split('\n')) {
      if (line.startsWith('commit:')) {
        const parsed = new Date(line.slice('commit:'.length));
        date = isNaN(parsed.getTime()) ? undefined : parsed;
      } else if (line.length > 0 && date) {
        const file = path.join(root.stdout.trim(), line);
        if (!timestamps.has(file)) timestamps.set(file, date);
      }
    }

    return timestamps;
  })();

  cache.set(dir, promise);
  return promise;
}

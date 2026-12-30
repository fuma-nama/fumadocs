import path from 'node:path';
import { describeChange, maxPatches } from './change';
import { configFor } from './config';
import { changedFiles, commit, fetchPull, type Git, mergeTree, openGit } from './git';
import { scheduleOf } from './jobs';
import { manifests } from './packages';
import {
  canEdit,
  isSiteConfig,
  otherSites,
  prefixOf,
  type PreparedTask,
  preparedTaskSchema,
  type Range,
  type Task,
} from './task';

/**
 * Fetches the commits of a task, and decides what its run may do.
 *
 * It reads the config of the current checkout, so call it where no agent has edited files yet.
 *
 * @returns `undefined` when the commits change no code, and nothing else is asked for, or when the config turns off `sync` for a push
 */
export async function prepare(task: Task): Promise<PreparedTask | undefined> {
  const git = await openGit();
  const site = siteOf(git);
  const { id, kind } = task;
  const base = await commit(git, task.base ?? 'HEAD');
  if (task.fork) await fetchFork(git, task.fork, task.range?.to);
  const config = await configFor(kind);
  if (task.push && config.jobs.sync === false) return;
  let change = '';
  const read = async (git: Git, range: Range, ignore: string[], repository?: string) => {
    // all repositories share the room of a message
    const room = maxPatches - change.length;
    // a request can be about the edits of the docs
    const include = repository || task.request ? undefined : config.include;
    change += await describeChange(git, range, ignore, { include, room, repository });
    // refs like `HEAD~1` mean another commit after the run checks out a pull request
    return {
      from: await commit(git, range.from),
      to: await commit(git, range.to ?? 'HEAD'),
    };
  };
  const sites = await sitesOf(git);
  const ignore = [...config.ignore, ...otherSites(site, sites)];
  const range = task.range && (await read(git, task.range, ignore));
  const code: Task['code'] = [];
  for (const { repository, dir, range } of task.code ?? []) {
    if (!dir) throw new Error(`the commits are of \`${repository}\`, add it to \`code\``);
    code.push({
      repository,
      dir,
      range: range && (await read(await openGit(dir), range, config.ignore, repository)),
    });
  }
  if (!change && !task.request && !kind && (range || code.some(({ range }) => range))) return;

  const files = task.fork ? [] : (task.files ?? filesOf(site, kind, config.include, ignore));
  return preparedTaskSchema.parse({
    ...task,
    ...(await continuePull(git, task, base, files)),
    range,
    code,
    change: change || undefined,
    site,
    branch:
      task.branch ?? `${prefixOf(id, branchScope(kind, site, sites))}${Date.now().toString(36)}`,
    base,
    files,
    generated: config.plugins.some((plugin) => plugin.beforeAgent || plugin.afterAgent)
      ? [...config.ignore, ...hostFiles]
      : undefined,
    schedule: scheduleOf(config.jobs),
    // none in a detached checkout
    target: task.target ?? ((await git('branch', '--show-current')).trim() || undefined),
    draft: config.draft ?? true,
    limits: config.limits ?? {},
  });
}

async function fetchFork(git: Git, number: number, head: string | undefined): Promise<void> {
  if (!head) throw new Error('a fork request needs the head commit');
  await fetchPull(git, number, head).catch((cause: unknown) => {
    throw new Error(
      `Could not verify the head of #${number}. Ask again after the next push, or run Factory locally on the contributor's branch.`,
      { cause },
    );
  });
}

/** decides whether the run goes on in the pull request of its task, and merges the base into it */
async function continuePull(
  git: Git,
  { id, fork, pull, request }: Task,
  base: string,
  files: string[],
): Promise<Pick<Task, 'pull' | 'request'>> {
  if (!pull || fork) return { pull: undefined, request };
  await commit(git, pull.head);
  if (!pull.own) return { pull, request };
  const { conflicts, blocked } = await checkMerge(git, pull.head, base, files);
  if (!blocked) return { pull: conflicts.length > 0 ? { ...pull, conflicts } : pull, request };
  // a push starts over from the base, while a comment keeps working on its branch
  if (id !== `pr-${pull.number}`) return { pull: undefined, request };
  return {
    pull: { ...pull, own: false },
    request: `${request ? `${request}\n\n` : ''}This pull request conflicts with its base, and you can't merge them because ${blocked}. Say in your summary that a person has to resolve the conflicts.`,
  };
}

/** the conflicts of a merge that the agent can resolve, or the reason why it can't */
async function checkMerge(
  git: Git,
  head: string,
  base: string,
  files: string[],
): Promise<{ conflicts: string[]; blocked?: string }> {
  const { tree, conflicts } = await mergeTree(git, head, base);
  if (!tree) return { conflicts, blocked: 'their histories have nothing in common' };
  if (conflicts.length === 0) return { conflicts };
  const blocked = new Set<string>();
  for (const file of conflicts) if (!canEdit(file, files)) blocked.add(file);
  // a merge with resolved conflicts commits all that the pull request changes
  for (const { path, link } of await changedFiles(git, base, tree))
    if (link || !canEdit(path, files)) blocked.add(path);
  if (blocked.size === 0) return { conflicts };
  return { conflicts, blocked: `these files aren't yours to change: ${[...blocked].join(', ')}` };
}

/** the docs site in the names of branches. The ones of a repository share the pull request of upgrades, because they all change the lockfile. */
export const branchScope = (kind: Task['kind'], site: string, sites: string[]): string =>
  sites.length > 1 && kind !== 'upgrade' ? site : '';

/** the folder of the site, relative to the root of the repository */
export const siteOf = ({ root }: Git) =>
  path.relative(root, process.cwd()).split(path.sep).join('/');

/** the folders of the docs sites in the repository, relative to its root */
export async function sitesOf(git: Git): Promise<string[]> {
  const sites = new Set<string>();
  for (const file of (await git('ls-files', '-z', ':(glob)**/factory.config.*')).split('\0'))
    if (isSiteConfig(file)) sites.add(file.slice(0, Math.max(0, file.lastIndexOf('/'))));
  return [...sites];
}

/** hosts run the CI of a branch before anyone reviews it, `publish()` refuses these too */
export const hostFiles = ['!**/.git*', '!**/.git*/**'];

function filesOf(site: string, kind: Task['kind'], include: string[], ignore: string[]): string[] {
  if (kind === 'init') {
    // the package, and what its Vite config needs
    const files = [...manifests];
    for (const name of ['AGENTS.md', 'CLAUDE.md', 'factory.config.ts', 'factory.vite.ts'])
      files.push(path.posix.join(site, name));
    return [...files, ...hostFiles];
  }
  // all of the new folder
  if (kind === 'create') return [site, ...hostFiles, path.posix.join(site, '.gitignore')];
  // globs leave out hidden files
  const files = [...include];
  if (kind === 'upgrade') files.push(path.posix.join(site, '**'));
  for (const file of ignore) files.push(`!${file}`);
  // after `ignore`, so that it can't drop the new versions
  if (kind === 'upgrade') files.push(...manifests);
  return [...files, ...hostFiles];
}

import path from 'node:path';
import { describeChange, maxPatches } from './change';
import { configFor } from './config';
import { commit, fetchPull, type Git, mergeConflicts, openGit, overlapFiles } from './git';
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
 * @returns `undefined` when the commits change no code, and nothing else is asked for
 */
export async function prepare(task: Task): Promise<PreparedTask | undefined> {
  const git = await openGit();
  const site = siteOf(git);
  const { id, kind } = task;
  let { request } = task;
  const base = await commit(git, task.base ?? 'HEAD');
  if (task.fork) {
    if (!task.range?.to) throw new Error('a fork request needs the head commit');
    await fetchPull(git, task.fork, task.range.to).catch((cause: unknown) => {
      throw new Error(
        `Could not verify the head of #${task.fork}. Ask again after the next push, or run Factory locally on the contributor's branch.`,
        { cause },
      );
    });
  }
  const config = await configFor(kind);
  let change = '';
  const read = async (git: Git, range: Range, ignore: string[], repository?: string) => {
    // all repositories share the room of a message
    const room = maxPatches - change.length;
    change += await describeChange(
      git,
      range,
      ignore,
      room,
      repository,
      !repository && !request ? config.include : undefined,
    );
    // refs like `HEAD~1` mean another commit after the run checks out a pull request
    return { from: await commit(git, range.from), to: await commit(git, range.to ?? 'HEAD') };
  };
  const sites = await sitesOf(git);
  // the docs sites of a repository share the pull request of upgrades, because they all change the lockfile
  const scope = sites.length > 1 && kind !== 'upgrade' ? site : '';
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
  if (!change && !request && !kind && (range || code.some(({ range }) => range))) return;

  const files = task.fork ? [] : (task.files ?? filesOf(site, kind, config.include, ignore));
  let pull = task.fork ? undefined : task.pull;
  if (pull) {
    await commit(git, pull.head);
    if (pull.own) {
      const merged = await mergeConflicts(git, pull.head, base);
      if (merged) {
        const { tree, conflicts } = merged;
        const details =
          conflicts.length > 0 && tree ? await overlapFiles(git, pull.head, base, tree) : undefined;
        const paths = new Set(conflicts);
        if (details) for (const file of details.overlap) paths.add(file.path);
        const link =
          details?.ours.find((file) => file.link) ?? details?.overlap.find((file) => file.link);
        const blocked = [...paths].filter((path) => !canEdit(path, files));
        if (details && !link && !blocked.length) pull = { ...pull, conflicts, merged: [...paths] };
        // a comment on a pull request with code conflicts keeps working on its branch, while a push starts over from the base
        else if (id === `pr-${pull.number}`) {
          pull = { ...pull, own: false };
          const reason = link
            ? `a link or submodule changed: ${link.path}`
            : blocked.length
              ? `the task cannot edit ${blocked.join(', ')}`
              : 'Git could not identify a common merge tree';
          request = `${request ? `${request}\n\n` : ''}The base was not merged because ${reason}. Explain what the maintainer should resolve manually.`;
        } else pull = undefined;
      }
    }
  }
  return preparedTaskSchema.parse({
    ...task,
    request,
    range,
    code,
    change: change || undefined,
    site,
    pull,
    branch: task.branch ?? `${prefixOf(id, scope)}${Date.now().toString(36)}`,
    base,
    files,
    // none in a detached checkout
    target: task.target ?? ((await git('branch', '--show-current')).trim() || undefined),
    draft: config.draft ?? true,
    limits: config.limits ?? {},
  });
}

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
  // globs leave out hidden files
  const files = kind === 'upgrade' ? [path.posix.join(site, '**')] : [...include];
  for (const file of ignore) files.push(`!${file}`);
  // after `ignore`, so that it can't drop the new versions
  if (kind === 'upgrade') files.push(...manifests);
  return [...files, ...hostFiles];
}

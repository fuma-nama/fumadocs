import path from 'node:path';
import { describeChange } from './change';
import { configFor, type LoadedConfig } from './config';
import { commit, type Git, merges, openGit } from './git';
import { manifests } from './packages';
import { branchPrefix, type PreparedTask, preparedTaskSchema, type Task } from './task';

/**
 * Fetches the commits of a task, and decides what its run may do.
 *
 * It reads the config of the current checkout, so call it where no agent has edited files yet.
 *
 * @returns `undefined` when the commits change no code, and nothing else is asked for
 */
export async function prepare(task: Task): Promise<PreparedTask | undefined> {
  const git = await openGit();
  const { id, kind, range, request } = task;
  const base = task.base ?? (await commit(git, 'HEAD'));
  let { pull } = task;
  if (pull) {
    await commit(git, pull.head);
    // the run and `publish` both merge the base, with a conflict the task gets a new pull request
    if (pull.own && !(await merges(git, pull.head, base))) pull = undefined;
  }
  const config = await configFor(kind);
  if (range?.repository && !task.code)
    throw new Error(`the commits are of \`${range.repository}\`, but no \`code\` is given`);
  const codeGit = range?.repository ? await openGit(task.code) : git;
  // a request can be about the edits of the docs, and `include` is about this repository
  const ignore =
    request || range?.repository ? config.ignore : [...config.ignore, ...config.include];
  const change = range && (await describeChange(codeGit, range, ignore));
  if (range && !change && !request) return;
  return preparedTaskSchema.parse({
    ...task,
    // refs like `HEAD~1` mean another commit after the run checks out a pull request
    range: range && {
      ...range,
      from: await commit(codeGit, range.from),
      to: await commit(codeGit, range.to ?? 'HEAD'),
    },
    change,
    pull,
    branch: task.branch ?? `${branchPrefix}${id}.${Date.now().toString(36)}`,
    base,
    files: task.files ?? filesOf(siteOf(git), kind, config),
    // none in a detached checkout
    target: task.target ?? ((await git('branch', '--show-current')).trim() || undefined),
    draft: config.draft ?? true,
    limits: config.limits ?? {},
  });
}

/** the folder of the site, relative to the root of the repository */
export const siteOf = ({ root }: Git) =>
  path.relative(root, process.cwd()).split(path.sep).join('/');

/** hosts run the CI of a branch before anyone reviews it, `publish()` refuses these too */
export const hostFiles = ['!**/.git*', '!**/.git*/**'];

function filesOf(site: string, kind: Task['kind'], config: LoadedConfig): string[] {
  if (kind === 'init') {
    // the package, and what its Vite config needs
    const files = [...manifests];
    for (const name of ['AGENTS.md', 'CLAUDE.md', 'factory.config.ts', 'factory.vite.ts'])
      files.push(path.posix.join(site, name));
    return files;
  }
  // globs leave out hidden files
  const files = kind === 'upgrade' ? [path.posix.join(site, '**')] : [...config.include];
  for (const file of config.ignore) files.push(`!${file}`);
  // after `ignore`, so that it can't drop the new versions
  if (kind === 'upgrade') files.push(...manifests);
  return [...files, ...hostFiles];
}

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NonZeroExitError, x } from 'tinyexec';

export interface Git {
  (...args: string[]): Promise<string>;
  /** root of the repository */
  root: string;
}

async function run(cwd: string, args: string[], env?: Record<string, string>): Promise<string> {
  try {
    const { stdout } = await x('git', args, {
      throwOnError: true,
      // a package of the site could have a command of this name
      nodePath: false,
      nodeOptions: { cwd, env: { GIT_TERMINAL_PROMPT: '0', ...env } },
    });
    return stdout;
  } catch (cause) {
    const stderr = cause instanceof NonZeroExitError && cause.output?.stderr.trim();
    throw new Error(`git ${args[0]}: ${stderr || (cause as Error).message}`, { cause });
  }
}

/** git in the repository of a folder */
export async function openGit(dir = '.'): Promise<Git> {
  const root = (await run('.', ['-C', dir, 'rev-parse', '--show-toplevel'])).trim();
  return Object.assign((...args: string[]) => run(root, args), { root });
}

/** `owner/name` of the remote `origin`, if it's on GitHub */
export async function repositoryOf(git: Git): Promise<string | undefined> {
  const remote = await git('remote', 'get-url', 'origin').catch(() => '');
  return /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\s*$/.exec(remote)?.[1];
}

/** the sha of a commit, fetched when the clone doesn't have it, like the head of a fork's pull request */
export async function commit(git: Git, ref: string): Promise<string> {
  const resolve = () => git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`);
  let sha = await resolve().catch(() => undefined);
  if (!sha && /^[0-9a-f]{40}$/.test(ref)) {
    await git('fetch', '--quiet', '--no-tags', 'origin', ref);
    sha = await resolve();
  }
  if (!sha)
    throw new Error(
      `unknown commit: ${ref} in ${git.root}, a shallow clone needs \`git fetch --unshallow\``,
    );
  return sha.trim();
}

export async function fetchPull(git: Git, number: number, head: string): Promise<void> {
  // Fetch through the base repository only. A force push can move the PR ref between the API call and fetch.
  const ref = `refs/pull/${number}/head`;
  const fetched = await git('fetch', '--quiet', '--no-tags', 'origin', ref).then(
    () => commit(git, 'FETCH_HEAD'),
    () => commit(git, head),
  );
  if (fetched !== head) throw new Error(`The head of #${number} changed. Request a new run.`);
}

/** whether a command of Git did all of it, the exit code of other errors isn't 1 */
export async function succeeds(command: Promise<unknown>): Promise<boolean> {
  try {
    await command;
    return true;
  } catch (error) {
    if (((error as Error).cause as NonZeroExitError | undefined)?.exitCode === 1) return false;
    throw error;
  }
}

/** the merge tree and conflicting files when merging `theirs` into `ours`, or `undefined` when they merge cleanly */
export async function mergeConflicts(
  git: Git,
  ours: string,
  theirs: string,
): Promise<{ tree: string; conflicts: string[] } | undefined> {
  try {
    await git('merge-tree', '--write-tree', '--name-only', '-z', ours, theirs);
    return undefined;
  } catch (error) {
    const cause = (error as Error).cause as NonZeroExitError | undefined;
    if (cause?.exitCode === 128 && /unrelated histories/i.test(cause.output?.stderr ?? ''))
      return { tree: '', conflicts: [] };
    if (cause?.exitCode !== 1) throw error;
    const parts = (cause.output?.stdout ?? '').split('\0');
    const end = parts.indexOf('', 1);
    return { tree: parts[0] ?? '', conflicts: end > 1 ? parts.slice(1, end) : [] };
  }
}

/** files changed on `ours` since the merge base with `theirs`, and every path whose merged state differs from a non-rename 3-way merge */
export async function overlapFiles(
  git: Git,
  ours: string,
  theirs: string,
  mergedTree: string,
): Promise<{ ours: ChangedFile[]; overlap: ChangedFile[] } | undefined> {
  const base = (await git('merge-base', ours, theirs).catch(() => '')).trim();
  if (!base) return;
  const [inOurs, inTheirs, diffFromOurs, diffFromTheirs] = await Promise.all([
    changedFiles(git, base, ours),
    changedFiles(git, base, theirs),
    changedFiles(git, ours, mergedTree),
    changedFiles(git, theirs, mergedTree),
  ]);
  const oursMap = new Map<string, ChangedFile>();
  for (const file of inOurs) oursMap.set(file.path, file);
  const theirsMap = new Map<string, ChangedFile>();
  for (const file of inTheirs) theirsMap.set(file.path, file);

  const overlap: ChangedFile[] = [];
  const seen = new Set<string>();
  const add = (file: ChangedFile) => {
    if (seen.has(file.path)) return;
    seen.add(file.path);
    overlap.push(file);
  };
  for (const file of inOurs) {
    const other = theirsMap.get(file.path);
    if (other && (other.sha !== file.sha || other.mode !== file.mode))
      add({ ...file, link: file.link || other.link });
  }
  for (const file of diffFromOurs) if (oursMap.has(file.path)) add(file);
  for (const file of diffFromTheirs) if (!oursMap.has(file.path)) add(file);
  return { ours: inOurs, overlap };
}

/** the working tree as a git tree, the index of the user stays untouched */
export async function snapshot(git: Git): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-factory-'));
  const env = { GIT_INDEX_FILE: path.join(dir, 'index') };
  try {
    const index = (await git('rev-parse', '--git-path', 'index')).trim();
    // with the known files of the index, git hashes only the changed ones
    await fs
      .cp(path.resolve(git.root, index), env.GIT_INDEX_FILE, {
        // it hashes the files that changed in the second of the index again
        preserveTimestamps: true,
      })
      .catch(() => undefined);
    // without what it can't add, like a repository without a commit
    await succeeds(run(git.root, ['add', '--all', '--ignore-errors'], env));
    try {
      return (await run(git.root, ['write-tree'], env)).trim();
    } catch {
      // unmerged stages copied from `.git/index` (e.g. file/directory conflicts) block write-tree
      await fs.rm(env.GIT_INDEX_FILE, { force: true });
      await succeeds(run(git.root, ['add', '--all', '--ignore-errors'], env));
      return (await run(git.root, ['write-tree'], env)).trim();
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export interface ChangedFile {
  path: string;
  removed: boolean;
  /** whether it is or was a symlink or a submodule */
  link: boolean;
  mode: string;
  sha: string;
}

/** the files that differ between two trees */
export async function changedFiles(git: Git, from: string, to: string): Promise<ChangedFile[]> {
  const out = await git('diff-tree', '-r', '-z', '--no-renames', from, to);
  const files: ChangedFile[] = [];
  const parts = out.split('\0');
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [before, after, , sha = ''] = parts[i].slice(1).split(' ');
    files.push({
      path: parts[i + 1],
      removed: after === '000000',
      link: /^1[26]/.test(before) || /^1[26]/.test(after),
      mode: after,
      sha,
    });
  }
  return files;
}

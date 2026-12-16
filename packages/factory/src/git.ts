import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

export interface Git {
  (...args: string[]): Promise<string>;
  /** root of the repository */
  root: string;
}

async function run(cwd: string, args: string[], env?: Record<string, string>): Promise<Buffer> {
  try {
    const { stdout } = await exec('git', args, {
      cwd,
      encoding: 'buffer',
      maxBuffer: 512 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env },
    });
    return stdout;
  } catch (cause) {
    const stderr = (cause as { stderr?: Buffer }).stderr?.toString().trim();
    throw new Error(`git ${args[0]}: ${stderr || (cause as Error).message}`, { cause });
  }
}

/** git in the repository of the current directory */
export async function openGit(): Promise<Git> {
  const root = (await run('.', ['rev-parse', '--show-toplevel'])).toString().trim();
  return Object.assign(async (...args: string[]) => (await run(root, args)).toString(), { root });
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
    throw new Error(`unknown commit: ${ref}, a shallow clone needs \`git fetch --unshallow\``);
  return sha.trim();
}

/** whether a command of Git did all of it, the exit code of other errors isn't 1 */
async function succeeds(command: Promise<unknown>): Promise<boolean> {
  try {
    await command;
    return true;
  } catch (error) {
    if ((error as { cause: { code?: number } }).cause.code === 1) return false;
    throw error;
  }
}

/** whether two commits merge without a conflict */
export const merges = (git: Git, ours: string, theirs: string): Promise<boolean> =>
  succeeds(git('merge-tree', '--write-tree', ours, theirs));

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
    return (await run(git.root, ['write-tree'], env)).toString().trim();
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export interface ChangedFile {
  path: string;
  removed: boolean;
  /** whether it is or was a symlink or a submodule */
  link: boolean;
}

/** the files that differ between two trees */
export async function changedFiles(git: Git, from: string, to: string): Promise<ChangedFile[]> {
  const out = await git('diff-tree', '-r', '-z', '--no-renames', from, to);
  const files: ChangedFile[] = [];
  const parts = out.split('\0');
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [before, after] = parts[i].slice(1).split(' ');
    files.push({
      path: parts[i + 1],
      removed: after === '000000',
      link: /^1[26]/.test(before) || /^1[26]/.test(after),
    });
  }
  return files;
}

/** a file of a tree in base64 */
export async function encoded(git: Git, tree: string, file: string): Promise<string> {
  return (await run(git.root, ['cat-file', 'blob', `${tree}:${file}`])).toString('base64');
}

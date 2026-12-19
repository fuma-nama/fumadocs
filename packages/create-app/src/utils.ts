import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path, { join } from 'node:path';
import { x } from 'tinyexec';

export async function copy(
  from: string,
  to: string,
  options: {
    rename?: (s: string) => string;
    filter?: (s: string) => boolean;
    filterDir?: (dir: string) => boolean;
  } = {},
): Promise<void> {
  const { rename = (s) => s, filterDir = () => true, filter = () => true } = options;
  const stats = await fs.stat(from);

  if (stats.isDirectory() && filterDir(from)) {
    const files = await fs.readdir(from);

    await Promise.all(
      files.map((file) => copy(path.join(from, file), path.join(to, file), options)),
    );
  }

  if (stats.isFile() && filter(from)) {
    to = rename(to);
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.copyFile(from, to);
  }
}

/** `dir` may not exist yet, then the check runs in its nearest existing parent */
export async function isInGitRepository(dir: string) {
  let cwd = path.resolve(dir);
  while (!existsSync(cwd)) cwd = path.dirname(cwd);
  const { exitCode } = await x('git', ['rev-parse', '--is-inside-work-tree'], {
    nodeOptions: { cwd },
  });

  return exitCode === 0;
}

async function isDefaultBranchSet(cwd: string) {
  const { exitCode } = await x('git', ['config', 'init.defaultBranch'], {
    nodeOptions: { cwd },
  });

  return exitCode === 0;
}

/*
Initialize a Git repo on the project.

Based on https://github.com/vercel/next.js/blob/canary/packages/create-next-app/helpers/git.ts
*/
export async function tryGitInit(cwd: string): Promise<boolean> {
  const { exitCode } = await x('git', ['--version']);
  if (exitCode !== 0) return false;

  // a clone of a new repository: the initial commit is ours
  if (await isInGitRepository(cwd))
    return (
      existsSync(join(cwd, '.git')) &&
      (await x('git', ['rev-parse', '--verify', '--quiet', 'HEAD'], { nodeOptions: { cwd } }))
        .exitCode !== 0
    );

  try {
    await x('git', ['init'], {
      throwOnError: true,
      nodeOptions: { cwd },
    });

    if (!(await isDefaultBranchSet(cwd))) {
      await x('git', ['checkout', '-b', 'main'], {
        throwOnError: true,
        nodeOptions: {
          cwd,
        },
      });
    }
    return true;
  } catch {
    await fs.rm(join(cwd, '.git'), { recursive: true, force: true });

    return false;
  }
}

/** the initial commit of a repository from `tryGitInit()`, returns Git's error when it fails */
export async function tryGitCommit(cwd: string): Promise<string | undefined> {
  for (const args of [
    ['add', '-A'],
    ['commit', '-m', 'Initial commit from Create Fumadocs App'],
  ]) {
    const { exitCode, stderr } = await x('git', args, { nodeOptions: { cwd } });
    if (exitCode !== 0) return stderr.trim();
  }
}

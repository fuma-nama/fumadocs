import fs from 'node:fs/promises';
import path from 'node:path';
import { commit, type Git, succeeds, unmergedFiles } from './git';
import { build, install, manifests } from './packages';
import type { PreparedTask } from './task';

/** what the workspace needs after a checkout of other commits */
export interface WorkspaceNeeds {
  install: boolean;
  build?: string;
}

/** checks out the commits of a task, and merges the base into a pull request of the factory */
export async function checkout(
  git: Git,
  { base, pull }: PreparedTask,
): Promise<WorkspaceNeeds | undefined> {
  const head = await commit(git, 'HEAD');
  const target = pull?.head ?? base;
  // the merge goes on a detached checkout, never on the branch of the user
  if (head === target && !pull?.own) return;
  // the hooks of the project are for people, like the conflicts that Git remembers
  const noHooks = ['-c', 'core.hooksPath=/dev/null', '-c', 'rerere.enabled=false'];
  await git(...noHooks, 'checkout', '--quiet', '--detach', target);
  if (pull?.own) {
    const identity = ['-c', 'user.name=fumadocs-factory', '-c', 'user.email=factory@localhost'];
    const options = ['--quiet', '--no-edit', '--no-verify', '--no-gpg-sign', '--ff'];
    const isMerged = await succeeds(
      git(...noHooks, ...identity, 'merge', ...options, '--no-autostash', base),
    );
    if (!isMerged && !pull.conflicts?.length) throw new Error(`merge conflict with ${base}`);
  }
  const globs: string[] = [];
  for (const glob of manifests) globs.push(`:(top,glob)${glob}`);
  // the index has the files with conflicts too
  const changed = await git('diff', '--cached', '--name-only', head, '--', ...globs);
  return { install: changed !== '', build: process.env.FUMADOCS_FACTORY_BUILD };
}

export async function prepareWorkspace(
  needs: WorkspaceNeeds | undefined,
  signal: AbortSignal,
  log: (message: string) => void,
): Promise<void> {
  if (needs?.install) {
    log('install packages');
    await install(signal);
  }
  if (needs?.build) {
    log(`build: ${needs.build}`);
    await build(needs.build, signal);
  }
}

/**
 * The conflicts of a pull request that are still to resolve.
 *
 * @param edits - of the agent, by path
 */
export async function unresolvedConflicts(
  git: Git,
  { base, pull }: PreparedTask,
  edits: ReadonlyMap<string, unknown>,
): Promise<string[]> {
  const conflicts = pull?.conflicts ?? [];
  if (conflicts.length === 0) return conflicts;
  const isMerging =
    (await succeeds(git('rev-parse', '--quiet', '--verify', 'MERGE_HEAD'))) ||
    (await succeeds(git('merge-base', '--is-ancestor', base, 'HEAD')));
  // without the merge, the edits of the base look like the ones of the agent
  if (!isMerging) return conflicts;
  const unmerged = new Set(await unmergedFiles(git));
  const unresolved: string[] = [];
  for (const file of conflicts) {
    const content = await fs.readFile(path.join(git.root, file), 'utf8').catch(() => '');
    if (
      content.includes(`>>>>>>> ${base}`) ||
      // Some have no markers, like one that a side removed. Git can also write them again with other names, while a page about Git can have its own, so `git add` accepts those.
      (unmerged.has(file) && (!edits.has(file) || /^>{7,} /m.test(content)))
    )
      unresolved.push(file);
  }
  return unresolved;
}

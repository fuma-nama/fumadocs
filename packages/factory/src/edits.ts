import { type ChangedFile, changedFiles, type Git, readBlob } from './git';
import type { RunState } from './round';
import { canChange, hasConflicts, type PreparedTask, type Result } from './task';

/** what changed in the checkout of a run, and who changed it */
export interface Edits {
  /** the files that a setup or the agent changed, also when they are back to what they were */
  touched: Set<string>;
  /** the edits of the agent, by path */
  own: Map<string, ChangedFile>;
  /** the files that hooks of plugins wrote and the agent left alone, with the hash of their content */
  written: Map<string, string>;
  /** the paths that the agent changed, but the task can't */
  leftOut: string[];
}

/** @param tree - the checkout when the agent ended its round */
export async function readEdits(git: Git, state: RunState, tree: string): Promise<Edits> {
  const touched = new Set(state.touched);
  for (const { path } of await changedFiles(git, state.tree, tree)) touched.add(path);

  const written = new Map(state.hooked);
  // not from `before`, a setup can start with other work of the user
  const changed: ChangedFile[] = [];
  for (const file of await changedFiles(git, state.prepared, tree)) {
    if (!touched.has(file.path)) continue;
    changed.push(file);
    if (written.get(file.path) !== file.blob) written.delete(file.path);
  }
  const leftOut: string[] = [];
  for (const file of changed) {
    // a command can write thousands, like a build
    if (leftOut.length === 100) break;
    if (!isAllowed(file, state.task, written)) leftOut.push(file.path);
  }

  // an agent that starts a merge again touches all of its files, but only its own edits still differ
  const own: Edits['own'] = new Map();
  for (const file of await changedFiles(git, state.before, tree))
    if (touched.has(file.path)) own.set(file.path, file);
  return { touched, own, written, leftOut };
}

/** whether a file can be in the pull request, platforms can't commit links */
export const isAllowed = (
  { path, link }: ChangedFile,
  { files, generated }: PreparedTask,
  written: Edits['written'],
) => !link && canChange(path, { files, generated: written.has(path) ? generated : undefined });

/** the files to publish, with the edits as they are in `tree` */
export async function collectFiles(
  git: Git,
  { task, before, prepared }: RunState,
  { own, written }: Edits,
  tree: string,
): Promise<Result['files']> {
  const isEdit = ({ path }: ChangedFile) => own.has(path) || written.has(path);
  const files: Result['files'] = [];
  const add = async (file: ChangedFile, from: string) => {
    if (!isAllowed(file, task, written)) return;
    const { path, removed, executable } = file;
    const content = removed ? null : await readBlob(git, from, path);
    files.push({ path, content, executable: executable || undefined });
  };
  const isMerge = hasConflicts(task);
  // a merge commit of the platform needs the rest of the pull request too, whatever a check did to it
  if (isMerge)
    for (const file of await changedFiles(git, task.base, prepared))
      if (!isEdit(file)) await add(file, prepared);
  for (const file of await changedFiles(git, isMerge ? task.base : before, tree))
    if (isEdit(file)) await add(file, tree);
  return files;
}

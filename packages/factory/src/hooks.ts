import type { FactoryPlugin } from './config';
import type { Edits } from './edits';
import { changedFiles, type Git, snapshot } from './git';
import { matches, type PreparedTask, type Result } from './task';
import { within } from './time';
import { bash } from './tools';

export interface HookContext {
  /** Whether the task or the run changed one of these files. Takes files, folders and globs, relative to the root of the repository. */
  changed: (...files: string[]) => boolean;
  /** Runs a shell command in the folder of `factory.config.ts`, and returns its output. It throws when the command fails. */
  exec: (command: string) => Promise<string>;
  signal: AbortSignal;
}

interface HookRun {
  git: Git;
  task: PreparedTask;
  plugins: FactoryPlugin[];
  /** the files that the agent changed */
  edits: Iterable<string>;
  signal: AbortSignal;
  log: (message: string) => void;
}

interface HookResult extends Pick<Edits, 'written'> {
  /** one for each hook, with the error of those that failed */
  checks: Result['checks'];
}

/** runs a hook of each plugin, one after the other */
export async function runHooks(
  hook: 'beforeAgent' | 'afterAgent',
  { git, task, plugins, edits, signal, log }: HookRun,
): Promise<HookResult> {
  const checks: Result['checks'] = [];
  const written: Edits['written'] = new Map();
  if (!plugins.some((plugin) => plugin[hook])) return { checks, written };
  let tree = await snapshot(git);
  const changed = new Set(edits);
  if (task.range) {
    const { from, to = 'HEAD' } = task.range;
    for (const { path } of await changedFiles(git, from, to)) changed.add(path);
    // a local run can be about changes without a commit
    for (const { path } of await changedFiles(git, 'HEAD', tree)) changed.add(path);
  }
  const context: HookContext = {
    signal,
    changed: (...files) => changed.values().some((path) => matches(path, files)),
    async exec(command) {
      const { failure, output } = await bash(command, { cwd: '.', signal });
      if (failure) throw new Error(`\`${command}\` failed: ${failure}\n\n${output}`);
      return output;
    },
  };
  for (const plugin of plugins) {
    if (!plugin[hook]) continue;
    log(`${hook}: ${plugin.name}`);
    let output: string | undefined;
    try {
      await within(signal, Promise.resolve(plugin[hook](context)));
    } catch (error) {
      // the start of a run fails with it, so it can't be empty
      output =
        (error as Error | undefined)?.message || String(error) || 'it failed without a message';
    }
    checks.push({ name: plugin.name, output });
    const next = await snapshot(git);
    for (const { path, blob } of await changedFiles(git, tree, next)) {
      written.set(path, blob);
      changed.add(path);
    }
    tree = next;
  }
  return { checks, written };
}

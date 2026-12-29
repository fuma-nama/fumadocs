import type { FactoryPlugin } from './config';
import { matches } from './task';
import { bash } from './tools';

export interface HookContext {
  /** Whether the task or the run changed one of these files. Takes files, folders and globs, relative to the root of the repository. */
  changed: (...files: string[]) => boolean;
  /** Runs a shell command in the folder of `factory.config.ts`, and returns its output. It throws when the command fails. */
  exec: (command: string) => Promise<string>;
  signal: AbortSignal;
}

/** @param paths - what the task and the run changed */
export async function runHook(
  plugin: FactoryPlugin,
  hook: 'beforeAgent' | 'afterAgent',
  paths: ReadonlySet<string>,
  signal: AbortSignal,
  log: (message: string) => void,
): Promise<void> {
  log(`${hook}: ${plugin.name}`);
  await plugin[hook]?.({
    signal,
    changed: (...files) => paths.values().some((path) => matches(path, files)),
    async exec(command) {
      const { failure, output } = await bash(command, { cwd: '.', signal });
      if (failure) throw new Error(`\`${command}\` failed: ${failure}\n\n${output}`);
      return output;
    },
  });
}

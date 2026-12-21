import { runInNewContext } from 'node:vm';
import type { Awaitable } from './config';
import {
  branchPrefix,
  canEdit,
  isBranchOf,
  isSiteConfig,
  otherSites,
  prefixOf,
  type PreparedTask,
  preparedTaskSchema,
  type Result,
  resultSchema,
  type Task,
} from './task';

export {
  branchPrefix,
  isBranchOf,
  isSiteConfig,
  otherSites,
  prefixOf,
  type PreparedTask,
  preparedTaskSchema,
  type Result,
  resultSchema,
  type Task,
};

export interface Published {
  /** the pull request, or the answer to a request without edits */
  url?: string;
}

/**
 * A system that tasks come from or results go to, like the host of the repository, a tracker or a chat.
 *
 * Its functions run next to tokens, and never where an agent works. So it is no option of `factory.config.ts`, which imports the site: pass it to `cli()`.
 */
export interface Platform {
  /**
   * The task of an issue, by what `--issue` got, or of the event that started this process. `undefined` leaves it to the next platform.
   *
   * Its `id` has up to 80 letters, digits, `-` and `_`.
   *
   * Answer only to people who can write to the repository: a run costs money, and the agent follows the request.
   */
  task?: (issue?: string) => Awaitable<Task | undefined>;
  /** The open pull request of an earlier run to continue on, with `own: true`. Its branch starts with `prefix`. The first answer counts. */
  pull?: (prefix: string) => Awaitable<Task['pull']>;
  /**
   * Adds the files to `task.pull`, or opens a pull request from `task.branch`. Without files, it answers in `task.thread`. `undefined` leaves it to the next platform, like a thread that isn't its own.
   *
   * The files are checked already. The text can come from anyone, so keep it from mentioning people and giving commands.
   */
  publish?: (task: PreparedTask, result: Result) => Awaitable<Published | undefined>;
  /** Tells others about a published result. Every platform runs, and errors are only logged. The text can come from anyone here too. */
  notify?: (task: PreparedTask, result: Result, published: Published) => Awaitable<void>;
}

/** hands a result to the platforms. It comes from the machine of the agent, so only the files that the task allows are taken. */
export async function publish(
  task: PreparedTask,
  input: unknown,
  platforms: Platform[],
): Promise<Published> {
  const result = resultSchema.parse(input);
  // a package of the site can write the task
  if (!task.branch.startsWith(branchPrefix))
    throw new Error(`the branch \`${task.branch}\` doesn't start with \`${branchPrefix}\``);
  const check = () => {
    const seen = new Set<string>();
    for (const { path } of result.files) {
      if (seen.has(path)) throw new Error(`duplicate file \`${path}\``);
      seen.add(path);
      if (!canEdit(path, task.files)) throw new Error(`the task can't change \`${path}\``);
    }
    for (const paths of [task.pull?.conflicts, task.pull?.merged])
      for (const path of paths ?? [])
        if (!seen.has(path)) throw new Error(`missing merge resolution for \`${path}\``);
  };
  // a glob like `{1..30000000}` takes hours
  runInNewContext('check()', { check }, { timeout: 2000 });

  let published: Published | undefined;
  for (const platform of platforms) published ??= await platform.publish?.(task, result);
  if (!published) {
    if (result.files.length > 0) throw new Error('no platform published the result');
    published = {};
  }
  for (const platform of platforms) {
    try {
      await platform.notify?.(task, result, published);
    } catch (error) {
      // the pull request is open, so the job didn't fail
      console.error(error);
    }
  }
  return published;
}

/** the outcome of a run in Markdown */
export function formatResult({ summary, checks, incomplete, leftOut }: Result): string {
  let out = summary;
  if (incomplete)
    out += '\n\n**The agent was stopped before it finished, so some pages can be missing.**';
  if (leftOut?.length)
    out += `\n\nThe agent also edited files that it isn't allowed to change, so these edits are left out: \`${leftOut.join('`, `')}\`. To allow them, add the files to \`include\` in \`factory.config.ts\`.`;
  if (checks.length > 0) out += '\n\n### Checks\n';
  for (const { name, output } of checks) {
    out += `\n- \`${name}\`: ${output ? 'failed' : 'passed'}`;
    // indented code can't be closed by its content, and the errors of most tools are at the end
    if (output) out += `\n\n${output.trimEnd().slice(-4000).replace(/^/gm, '      ')}`;
  }
  return out;
}

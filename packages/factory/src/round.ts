import { addAbortListener } from 'node:events';
import path from 'node:path';
import type { ToolSet } from 'ai';
import { type Answer, reached, type Round } from './agent';
import { checkout, prepareWorkspace, unresolvedConflicts, type WorkspaceNeeds } from './checkout';
import { configFor, type LoadedConfig } from './config';
import {
  type ChangedFile,
  changedFiles,
  type Git,
  openGit,
  readBlob,
  snapshot,
  unmergedFiles,
} from './git';
import { runHook } from './hooks';
import { integration } from './integrations';
import { requestOfJobs } from './jobs';
import { formatResult } from './platform';
import { siteOf } from './prepare';
import { check, describeInstructions, describeTask, initRequest } from './prompt';
import { canChange, canEdit, matches, type PreparedTask, type Result } from './task';
import { bash, createTools, describeTools } from './tools';

export type Log = (message: string) => void;

/** A run between its rounds, plain data for another process. After an upgrade, a newer version of this package reads it. */
export interface RunState extends Round {
  task: PreparedTask;
  /** when the time of the run is up */
  end: number;
  round: number;
  /** the tree that the edits are compared with */
  before: string;
  /** trees of the checkout: before the agent, and after the last checks */
  prepared: string;
  tree: string;
  /** the files that a setup or the agent changed. What only a check writes is no edit, like generated types. */
  touched: string[];
  /** the files from hooks of plugins that the task allows, missing when no plugin has hooks */
  generated?: string[];
  /** left to do until the conflicts are resolved */
  pending?: WorkspaceNeeds;
  checks: string[];
  /** the names of the tools from the config */
  ownTools: string[];
}

const hasConflicts = ({ pull }: PreparedTask) => Boolean(pull?.conflicts?.length);

/** prepares the checkout and what the agent gets, nothing is left to do without a `prompt` */
export async function start(
  task: PreparedTask,
  log: Log,
): Promise<{ state: RunState; config: LoadedConfig; tools: ToolSet }> {
  const git = await openGit();
  const site = siteOf(git);
  const isMerge = hasConflicts(task);
  const end = Date.now() + task.limits.minutes * 60_000;
  using time = until(end);
  // markers of conflicts can be in any file that the config or an installation reads, so a merge comes after the config, and its installation once they are resolved
  if (!isMerge) await prepareWorkspace(await checkout(git, task), time.signal, log);
  const config = await within(time.signal, configFor(task.kind));
  const { request, done } = await requestOf(task, config, site, time.signal, log);
  let pending: WorkspaceNeeds | undefined;
  if (isMerge && !done) {
    pending = await checkout(git, task);
    // a merge can name them after its branches
    const conflicts = await unmergedFiles(git);
    if (conflicts.length > 0) task = { ...task, pull: { ...task.pull!, conflicts } };
  }

  const ownTools = done ? {} : await within(time.signal, Promise.resolve(config.tools()));
  const tools = { ...createTools(git.root), ...ownTools };
  // the files that were written before the agent are part of the result
  const isSetup = task.kind === 'init' || task.kind === 'create';
  const before =
    isSetup && !isMerge ? (await git('rev-parse', 'HEAD^{tree}')).trim() : await snapshot(git);
  // a command could fail on the markers of conflicts
  if (!done && !isMerge) {
    const changed = await changedByTask(git, task);
    for (const plugin of config.plugins)
      if (plugin.beforeAgent)
        await within(time.signal, runHook(plugin, 'beforeAgent', changed, time.signal, log));
  }
  const prepared = await snapshot(git);
  const checks = [check, ...config.checks];
  if (task.kind === 'create') checks.push('npm run build');
  const touched: string[] = [];
  const generated: string[] = [];
  for (const { path } of await changedFiles(git, before, prepared)) {
    touched.push(path);
    if (canChange(path, task)) generated.push(path);
  }
  const state: RunState = {
    task,
    end,
    round: 0,
    before,
    prepared,
    tree: prepared,
    touched,
    generated: task.generated && generated,
    pending,
    checks,
    instructions: await describeInstructions(git, task, config),
    tools: await describeTools(tools),
    ownTools: Object.keys(ownTools),
    web: config.knowledge.web === undefined,
    prompt: done ? undefined : describeTask({ ...task, request }, config, site),
    result: {
      title: task.title,
      summary: done ?? '',
      files: [],
      checks: [],
      incomplete: false,
      tokens: { input: 0, cached: 0, output: 0 },
    },
  };
  return { state, config, tools };
}

/** what to ask the agent for, or why nothing is left to do */
async function requestOf(
  task: PreparedTask,
  config: LoadedConfig,
  site: string,
  signal: AbortSignal,
  log: Log,
): Promise<{ request?: string; done?: string }> {
  const { kind, request } = task;
  // services with an older version of this package only name the kind
  const jobs = task.jobs ?? (kind === 'upgrade' ? [{ name: kind }] : undefined);
  if (kind === 'init') {
    const { setup } = await integration();
    return { request: initRequest(path.posix.join(site, 'AGENTS.md'), setup) };
  }
  if (kind === 'create') {
    const { create } = await integration();
    if (!create) throw new Error('Factory can only create docs sites with Fumadocs.');
    return { request: create(site, request) };
  }
  if (!jobs || request) return { request };
  if (!jobs.some(({ name }) => config.jobs[name]))
    return { done: `\`factory.config.ts\` has no job \`${jobs[0].name}\`.` };
  log('look for what the jobs have to do');
  const work = await within(signal, requestOfJobs(jobs, config.jobs, signal));
  if (work) return { request: work };
  return hasConflicts(task)
    ? { request: 'Nothing else is left to do, only resolve the conflicts.' }
    : { done: 'Everything is up to date.' };
}

/** the files of this repository that the commits of a task changed */
async function changedByTask(git: Git, { range }: PreparedTask): Promise<Set<string>> {
  const paths = new Set<string>();
  if (range)
    for (const { path } of await changedFiles(git, range.from, range.to ?? 'HEAD')) paths.add(path);
  return paths;
}

/** ends a round: the state has the next `prompt` when the agent has to fix something, or else the edits */
export async function finish(state: RunState, answer: Answer, log: Log): Promise<RunState> {
  const git = await openGit();
  using time = until(state.end);
  const { task, round, prepared } = state;
  const isMerge = hasConflicts(task);
  const edited = await snapshot(git);
  const generated = new Set(state.generated);
  const { touched, edits, leftOut } = await readEdits(git, state, generated, edited);
  const unresolved = await unresolvedConflicts(git, task, edits);

  const hasAnswer = 'text' in answer;
  const incomplete = !hasAnswer || answer.incomplete;
  const result: Result = { ...state.result, leftOut, incomplete };
  // without more edits, the checks fail like before, and the summary stays true
  const isSame = round > 0 && edited === state.tree && unresolved.length === 0;
  const feedback: string[] = [];
  let { pending } = state;
  let tree = edited;
  if (!hasAnswer) {
    if ('failed' in answer && edited === prepared) throw new Error(answer.failed);
    // the edits until here are paid for, a person can finish them
    const reason = 'stopped' in answer ? answer.stopped : `The model failed: ${answer.failed}`;
    log(reason);
    result.summary ||= reason;
  } else if (!isSame) {
    // a reply shows no title
    if (answer.text && edits.size === 0 && !isMerge) result.summary = answer.text;
    else if (answer.text) Object.assign(result, splitSummary(answer.text, result));
    else result.summary ||= 'The model ended without an answer.';

    if (leftOut.length > 0)
      feedback.push(`Revert these files, the task can't change them:\n\n- ${leftOut.join('\n- ')}`);
    result.checks = [];
    if (unresolved.length > 0)
      feedback.push(
        `Resolve the conflicts in these files. For one without markers, or with markers that belong to it, choose with \`git add\` or \`git rm\`. If you ended the merge, start it again with \`git merge ${task.base}\`.\n\n- ${unresolved.join('\n- ')}`,
      );
    else if (
      isMerge ||
      // hooks have work without edits too, but an answer opens no pull request
      (state.generated && !task.thread) ||
      edits.values().some((file) => isAllowed(file, task, generated))
    ) {
      ({ checks: result.checks, pending } = await runChecks(
        git,
        { ...state, result },
        edits,
        generated,
        time.signal,
        log,
      ));
      // the edits as they were before, one that the end of the time interrupted can leave half of a file
      if (time.signal.aborted) result.incomplete = true;
      else tree = await snapshot(git);
    }
    for (const { name, output } of result.checks)
      if (output) feedback.push(`The check \`${name}\` fails:\n\n${output}`);
  }

  if (feedback.length > 0 && !result.incomplete && round < 2)
    return {
      ...state,
      pending,
      round: round + 1,
      tree,
      touched: [...touched],
      generated: state.generated && [...generated],
      result,
      prompt: `${feedback.join('\n\n')}\n\nFix what your edits caused, and leave the rest. Then end with the title and the summary of all your edits again, for a reviewer who never saw this failure.`,
    };

  if (unresolved.length > 0)
    throw new Error(`merge conflicts were not resolved in: ${unresolved.join(', ')}`);
  // the template alone is no docs, its sample pages are gone before the agent starts
  if (task.kind === 'create' && !task.pull && !edits.keys().some((file) => file.endsWith('.mdx')))
    throw new Error(formatResult(result));
  result.files = await collectFiles(git, state, edits, generated, tree);
  if (result.files.length === 0) {
    // a later run has to do it, only who waits for an answer gets one
    if (result.incomplete && !task.thread) throw new Error(formatResult(result));
    if (isMerge)
      result.summary +=
        '\n\nWith its conflicts resolved, nothing is left of this pull request. You can close it.';
  }
  return { ...state, prompt: undefined, result };
}

/** platforms can't commit links */
const isAllowed = (
  { path, link }: ChangedFile,
  { files }: PreparedTask,
  generated: ReadonlySet<string>,
) => !link && (canEdit(path, files) || generated.has(path));

/** finds the work of the agent in what changed */
async function readEdits(
  git: Git,
  state: RunState,
  generated: ReadonlySet<string>,
  edited: string,
) {
  const touched = new Set(state.touched);
  for (const { path } of await changedFiles(git, state.tree, edited)) touched.add(path);
  // an agent that starts a merge again touches all of its files, but only its own edits still differ
  const edits = new Map<string, ChangedFile>();
  for (const file of await changedFiles(git, state.before, edited))
    if (touched.has(file.path)) edits.set(file.path, file);
  const leftOut: string[] = [];
  // not of `before`, a setup can start with other work of the user
  for (const file of await changedFiles(git, state.prepared, edited)) {
    // a command can write thousands, like a build
    if (leftOut.length === 100) break;
    if (touched.has(file.path) && !isAllowed(file, state.task, generated)) leftOut.push(file.path);
  }
  return { touched, edits, leftOut };
}

/** @param generated - gets what the hooks write */
async function runChecks(
  git: Git,
  state: RunState,
  edits: ReadonlyMap<string, ChangedFile>,
  generated: Set<string>,
  signal: AbortSignal,
  log: Log,
): Promise<Pick<Result, 'checks'> & Pick<RunState, 'pending'>> {
  const { task, pending } = state;
  let { checks } = state;
  try {
    await prepareWorkspace(pending, signal, log);
  } catch (error) {
    return { checks: [{ name: 'install', output: (error as Error).message }], pending };
  }
  const results: Result['checks'] = [];
  let config: LoadedConfig | undefined;
  // the config of a setup is what the agent wrote
  if (task.kind === 'init' || state.generated) {
    try {
      config = await within(signal, configFor(task.kind));
    } catch (error) {
      return { checks: [{ name: check, output: (error as Error).message }] };
    }
  }
  if (config && state.generated) {
    const changed = await changedByTask(git, task);
    for (const path of edits.keys()) changed.add(path);
    const before = await snapshot(git);
    for (const plugin of config.plugins) {
      if (!plugin.afterAgent) continue;
      let output: string | undefined;
      try {
        await within(signal, runHook(plugin, 'afterAgent', changed, signal, log));
      } catch (error) {
        output = (error as Error).message;
      }
      results.push({ name: plugin.name, output });
    }
    for (const file of await changedFiles(git, before, await snapshot(git))) {
      if (canChange(file.path, task)) generated.add(file.path);
      else state.result.leftOut?.push(file.path);
    }
    if (edits.size === 0 && generated.size === 0) return { checks: results };
  }
  if (config && task.kind === 'init') {
    checks = [check, ...config.checks];
    const files = (await git('ls-files', '-z', '-co', '--exclude-standard')).split('\0');
    if (config.include.length > 0 && !files.some((file) => matches(file, config.include)))
      results.push({
        name: 'include',
        output: '`include` matches no file. Its paths are relative to the root of the repository.',
      });
  }
  for (const name of checks) {
    log(`check: ${name}`);
    const { failure, output } = await bash(name, { cwd: '.', signal });
    results.push({ name, output: failure && `${output}\n${failure}` });
  }
  return { checks: results };
}

/** the files to publish, with the edits as they are in `tree` */
async function collectFiles(
  git: Git,
  { task, before, prepared }: RunState,
  edits: ReadonlyMap<string, ChangedFile>,
  generated: ReadonlySet<string>,
  tree: string,
): Promise<Result['files']> {
  const isEdit = ({ path }: ChangedFile) => edits.has(path) || generated.has(path);
  const files: Result['files'] = [];
  const add = async (file: ChangedFile, from: string) => {
    if (!isAllowed(file, task, generated)) return;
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

function splitSummary(text: string, { title, summary }: Result): Pick<Result, 'title' | 'summary'> {
  // not every model keeps to the format, some write `Title:` before it
  const [first, ...rest] = text
    .replace(/^[#*\s]*title[*\s]*[:\n]/i, '')
    .trim()
    .split('\n');
  const headline = first.replace(/^[#*\s]*(docs:\s*)?|[*\s.]+$/gi, '');
  const body = rest.join('\n').trim();
  return body && headline.length <= 100
    ? { title: headline, summary: body }
    : { title, summary: summary || text.trim() };
}

/** a signal for the end of a run. It also keeps Node.js open for a tool that waits for nothing. */
export function until(end: number): Disposable & { signal: AbortSignal } {
  const time = new AbortController();
  const timeout = setTimeout(
    () => time.abort(new Error(reached('minutes'))),
    Math.max(0, end - Date.now()),
  );
  return { signal: time.signal, [Symbol.dispose]: () => clearTimeout(timeout) };
}

/** also ends the wait for what ignores the signal, like a tool */
export function within<T>(signal: AbortSignal, work: PromiseLike<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    addAbortListener(signal, () => reject(signal.reason));
    work.then(resolve, reject);
  });
}

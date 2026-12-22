import { addAbortListener } from 'node:events';
import fs from 'node:fs/promises';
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
import { upgrade } from './packages';
import { formatResult } from './platform';
import { siteOf } from './prepare';
import { check, describeInstructions, describeTask, initRequest } from './prompt';
import { canEdit, type PreparedTask, type Result } from './task';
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
  const prepared = await snapshot(git);
  // the files that `fumadocs feature factory` wrote are part of the result
  const isSetup = task.kind === 'init' && !isMerge;
  const before = isSetup ? (await git('rev-parse', 'HEAD^{tree}')).trim() : prepared;
  const touched: string[] = [];
  for (const { path } of await changedFiles(git, before, prepared)) touched.push(path);
  const state: RunState = {
    task,
    end,
    round: 0,
    before,
    prepared,
    tree: prepared,
    touched,
    pending,
    checks: [check, ...config.checks],
    instructions: await describeInstructions(git, config.include),
    tools: await describeTools(tools),
    ownTools: Object.keys(ownTools),
    prompt: done ? undefined : describeTask({ ...task, request }, config.checks, site),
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
  if (kind === 'init') return { request: initRequest(path.posix.join(site, 'AGENTS.md')) };
  if (kind !== 'upgrade' || request) return { request };
  if (config.upgrade === false)
    return { done: 'The config turned upgrades off, with `upgrade: false`.' };
  log('look for updates');
  const updates = await upgrade(signal);
  if (updates) return { request: updates };
  return hasConflicts(task)
    ? { request: 'Everything is up to date, only resolve the conflicts.' }
    : { done: 'Everything is up to date.' };
}

/** ends a round: the state has the next `prompt` when the agent has to fix something, or else the edits */
export async function finish(state: RunState, answer: Answer, log: Log): Promise<RunState> {
  const git = await openGit();
  using time = until(state.end);
  const { task, round, prepared } = state;
  const isMerge = hasConflicts(task);
  const edited = await snapshot(git);
  const { touched, edits, leftOut } = await readEdits(git, state, edited);
  const unresolved = await unresolvedConflicts(git, task, edits);

  const result: Result = { ...state.result, leftOut };
  const feedback: string[] = [];
  let { pending } = state;
  let tree = edited;
  if (!('text' in answer)) {
    if ('failed' in answer && edited === prepared) throw new Error(answer.failed);
    // the edits until here are paid for, a person can finish them
    const reason = 'stopped' in answer ? answer.stopped : `The model failed: ${answer.failed}`;
    log(reason);
    result.summary ||= reason;
    result.incomplete = true;
  } else {
    result.incomplete = answer.incomplete;
    // without more edits, the checks fail like before, and the summary stays true
    if (round === 0 || edited !== state.tree || unresolved.length > 0) {
      // a reply shows no title
      if (answer.text && edits.size === 0 && !isMerge) result.summary = answer.text;
      else if (answer.text) Object.assign(result, splitSummary(answer.text, result));
      else result.summary ||= 'The model ended without an answer.';

      if (leftOut.length > 0)
        feedback.push(
          `Revert these files, the task can't change them:\n\n- ${leftOut.join('\n- ')}`,
        );
      result.checks = [];
      if (unresolved.length > 0)
        feedback.push(
          `Resolve the conflicts in these files. For one without markers, or with markers that belong to it, choose with \`git add\` or \`git rm\`. If you ended the merge, start it again with \`git merge ${task.base}\`.\n\n- ${unresolved.join('\n- ')}`,
        );
      else if (isMerge || edits.values().some((file) => isAllowed(file, task))) {
        ({ checks: result.checks, pending } = await runChecks(state, time.signal, log));
        tree = await snapshot(git);
      }
      for (const { name, output } of result.checks)
        if (output) feedback.push(`The check \`${name}\` fails:\n\n${output}`);
    }
  }

  if (feedback.length > 0 && !result.incomplete && round < 2)
    return {
      ...state,
      pending,
      round: round + 1,
      tree,
      touched: [...touched],
      result,
      prompt: `${feedback.join('\n\n')}\n\nFix what your edits caused, and leave the rest. Then end with the title and the summary of all your edits again.`,
    };

  if (unresolved.length > 0)
    throw new Error(`merge conflicts were not resolved in: ${unresolved.join(', ')}`);
  result.files = await collectFiles(git, state, edits, tree);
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
const isAllowed = ({ path, link }: ChangedFile, { files }: PreparedTask) =>
  !link && canEdit(path, files);

/** finds the work of the agent in what changed */
async function readEdits(git: Git, state: RunState, edited: string) {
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
    if (touched.has(file.path) && !isAllowed(file, state.task)) leftOut.push(file.path);
  }
  return { touched, edits, leftOut };
}

async function runChecks(
  { checks, pending }: RunState,
  signal: AbortSignal,
  log: Log,
): Promise<Pick<Result, 'checks'> & Pick<RunState, 'pending'>> {
  try {
    await prepareWorkspace(pending, signal, log);
  } catch (error) {
    if (signal.aborted) throw error;
    return { checks: [{ name: 'install', output: (error as Error).message }], pending };
  }
  const results: Result['checks'] = [];
  for (const name of checks) {
    log(`check: ${name}`);
    const { failure, output } = await bash(name, { cwd: '.', signal });
    results.push({ name, output: failure && `${output}\n${failure}` });
  }
  return { checks: results };
}

/** the files to publish, with the edits as they are in the checkout now */
async function collectFiles(
  git: Git,
  { task, before, prepared }: RunState,
  edits: ReadonlyMap<string, ChangedFile>,
  tree: string,
): Promise<Result['files']> {
  const files: Result['files'] = [];
  const add = async (file: ChangedFile, read: () => Promise<string>) => {
    if (!isAllowed(file, task)) return;
    const { path, removed, executable } = file;
    const content = removed ? null : await read();
    files.push({ path, content, executable: executable || undefined });
  };
  const isMerge = hasConflicts(task);
  // a merge commit of the platform needs the rest of the pull request too, whatever a check did to it
  if (isMerge)
    for (const file of await changedFiles(git, task.base, prepared))
      if (!edits.has(file.path)) await add(file, () => readBlob(git, prepared, file.path));
  for (const file of await changedFiles(git, isMerge ? task.base : before, tree))
    if (edits.has(file.path))
      await add(file, () => fs.readFile(path.join(git.root, file.path), 'base64'));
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

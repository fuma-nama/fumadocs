import path from 'node:path';
import type { ToolSet } from 'ai';
import type { Answer, Round } from './agent';
import { checkout, prepareWorkspace, unresolvedConflicts, type WorkspaceNeeds } from './checkout';
import { configFor, type LoadedConfig } from './config';
import { collectFiles, type Edits, isAllowed, readEdits } from './edits';
import { changedFiles, type Git, openGit, snapshot, unmergedFiles } from './git';
import { runHooks } from './hooks';
import { integration } from './integrations';
import { requestOfJobs } from './jobs';
import { formatResult } from './platform';
import { siteOf } from './prepare';
import { check, describeInstructions, describeTask, initRequest } from './prompt';
import { canChange, hasConflicts, matches, type PreparedTask, type Result } from './task';
import { until, within } from './time';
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
  /** of `Edits`. What only a check writes is no edit, like generated types. */
  touched: string[];
  /** `written` of `Edits`, with the files that the agent overwrote. Older versions have none. */
  hooked?: [path: string, blob: string][];
  /** left to do until the conflicts are resolved */
  pending?: WorkspaceNeeds;
  checks: string[];
  /** the names of the tools from the config */
  ownTools: string[];
}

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
  let written: Edits['written'] = new Map();
  // a command could fail on the markers of conflicts
  if (!done && !isMerge) {
    const run = { git, task, plugins: config.plugins, edits: [], signal: time.signal, log };
    const hooks = await runHooks('beforeAgent', run);
    for (const { output } of hooks.checks) if (output) throw new Error(output);
    written = hooks.written;
  }
  const prepared = await snapshot(git);
  const checks = [check, ...config.checks];
  if (task.kind === 'create') checks.push('npm run build');
  const touched: string[] = [];
  for (const { path } of await changedFiles(git, before, prepared))
    if (!written.has(path)) touched.push(path);
  const state: RunState = {
    task,
    end,
    round: 0,
    before,
    prepared,
    tree: prepared,
    touched,
    hooked: [...written],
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
    if (!create) throw new Error('Factory can only create docs sites with Fumadocs or Fumapress.');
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

/** ends a round: the state has the next `prompt` when the agent has to fix something, or else the edits */
export async function finish(state: RunState, answer: Answer, log: Log): Promise<RunState> {
  const git = await openGit();
  using time = until(state.end);
  const { task, round } = state;
  let tree = await snapshot(git);
  let edits = await readEdits(git, state, tree);
  const unresolved = await unresolvedConflicts(git, task, edits.own);
  const hasWork =
    hasConflicts(task) || edits.own.values().some((file) => isAllowed(file, task, edits.written));
  // a question without commits only gets an answer, what hooks write opens no pull request for it
  const isReply = !hasWork && task.thread !== undefined && !task.range;

  let result: Result = { ...state.result, leftOut: edits.leftOut, incomplete: true };
  let { pending } = state;
  let feedback = '';
  if (!('text' in answer)) {
    if ('failed' in answer && tree === state.prepared) throw new Error(answer.failed);
    // the edits until here are paid for, a person can finish them
    const reason = 'stopped' in answer ? answer.stopped : `The model failed: ${answer.failed}`;
    log(reason);
    result.summary ||= reason;
  } else if (round > 0 && tree === state.tree && unresolved.length === 0) {
    // without more edits, the checks fail like before, and the summary stays true
    result.incomplete = answer.incomplete;
  } else {
    // a reply shows no title
    const isAnswer = edits.own.size === 0 && !hasConflicts(task);
    result = {
      ...result,
      ...(isAnswer && answer.text ? { summary: answer.text } : splitSummary(answer.text, result)),
      checks: [],
      incomplete: answer.incomplete,
    };
    // hooks can have work without edits
    if (unresolved.length === 0 && (hasWork || (task.generated && !isReply))) {
      const checked = await runChecks(git, state, edits, time.signal, log);
      ({ pending } = checked);
      result.checks = checked.checks;
      edits = { ...edits, written: checked.written };
      // the edits as they were before, one that the end of the time interrupted can leave half of a file
      if (time.signal.aborted) result.incomplete = true;
      else tree = await snapshot(git);
    }
    feedback = describeProblems(task, edits, unresolved, result);
  }

  if (feedback && !result.incomplete && round < 2)
    return {
      ...state,
      pending,
      round: round + 1,
      tree,
      touched: [...edits.touched],
      // with those that the agent overwrote, it can still restore them
      hooked: [...new Map([...(state.hooked ?? []), ...edits.written])],
      result,
      prompt: `${feedback}\n\nFix what your edits caused, and leave the rest. Then end with the title and the summary of all your edits again, for a reviewer who never saw this failure.`,
    };

  if (unresolved.length > 0)
    throw new Error(`merge conflicts were not resolved in: ${unresolved.join(', ')}`);
  if (!isReply) {
    result.files = await collectFiles(git, state, edits, tree);
    const leftOut = [...edits.leftOut];
    for (const path of edits.written.keys()) if (!canChange(path, task)) leftOut.push(path);
    result.leftOut = leftOut;
  }
  assertUseful(task, result);
  if (result.files.length === 0 && hasConflicts(task))
    result.summary +=
      '\n\nWith its conflicts resolved, nothing is left of this pull request. You can close it.';
  return { ...state, prompt: undefined, result };
}

/** throws when a run has nothing to show, and a later one has to do its work */
function assertUseful({ kind, pull, thread }: PreparedTask, result: Result): void {
  const { files, incomplete } = result;
  // the template alone is no docs, its sample pages are gone before the agent starts
  const isEmptySite =
    kind === 'create' &&
    !pull &&
    !files.some(({ path, content }) => content !== null && path.endsWith('.mdx'));
  // only who waits for an answer gets one
  if (isEmptySite || (files.length === 0 && incomplete && !thread))
    throw new Error(formatResult(result));
}

/** what the agent has to fix in another round, empty when nothing is wrong */
function describeProblems(
  { base }: PreparedTask,
  { leftOut }: Edits,
  unresolved: string[],
  { checks }: Result,
): string {
  const problems: string[] = [];
  if (leftOut.length > 0)
    problems.push(`Revert these files, the task can't change them:\n\n- ${leftOut.join('\n- ')}`);
  if (unresolved.length > 0)
    problems.push(
      `Resolve the conflicts in these files. For one without markers, or with markers that belong to it, choose with \`git add\` or \`git rm\`. If you ended the merge, start it again with \`git merge ${base}\`.\n\n- ${unresolved.join('\n- ')}`,
    );
  for (const { name, output } of checks)
    if (output) problems.push(`The check \`${name}\` fails:\n\n${output}`);
  return problems.join('\n\n');
}

/** runs the hooks of plugins, then the checks */
async function runChecks(
  git: Git,
  { task, checks: commands, pending }: RunState,
  { own, written }: Edits,
  signal: AbortSignal,
  log: Log,
): Promise<Pick<Result, 'checks'> & Pick<Edits, 'written'> & Pick<RunState, 'pending'>> {
  try {
    await prepareWorkspace(pending, signal, log);
  } catch (error) {
    return { checks: [{ name: 'install', output: (error as Error).message }], written, pending };
  }
  const checks: Result['checks'] = [];
  const isInit = task.kind === 'init';
  if (isInit || task.generated) {
    let config: LoadedConfig;
    try {
      config = await within(signal, configFor(task.kind));
    } catch (error) {
      return { checks: [{ name: check, output: (error as Error).message }], written };
    }
    const edits = [...own.keys(), ...written.keys()];
    const run = { git, task, plugins: config.plugins, edits, signal, log };
    const hooks = await runHooks('afterAgent', run);
    checks.push(...hooks.checks);
    written = new Map([...written, ...hooks.written]);
    if (own.size === 0 && written.size === 0) return { checks, written };
    if (isInit) {
      // the config is what the agent wrote
      commands = [check, ...config.checks];
      const files = (await git('ls-files', '-z', '-co', '--exclude-standard')).split('\0');
      if (config.include.length > 0 && !files.some((file) => matches(file, config.include)))
        checks.push({
          name: 'include',
          output:
            '`include` matches no file. Its paths are relative to the root of the repository.',
        });
    }
  }
  for (const name of commands) {
    log(`check: ${name}`);
    const { failure, output } = await bash(name, { cwd: '.', signal });
    checks.push({ name, output: failure && `${output}\n${failure}` });
  }
  return { checks, written };
}

function splitSummary(text: string, { title, summary }: Result): Pick<Result, 'title' | 'summary'> {
  if (!text) return { title, summary: summary || 'The model ended without an answer.' };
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

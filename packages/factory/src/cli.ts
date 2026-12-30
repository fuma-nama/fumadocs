import { writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { parseArgs, stripVTControlCharacters } from 'node:util';
import { z } from 'zod';
import packageJson from '../package.json' with { type: 'json' };
import type { Answer, ToolCalls } from './agent';
import { formatResult, type Platform } from './platform';
import { loadConfig } from './config';
import { openGit, repositoryOf } from './git';
import { dueJobs } from './jobs';
import { branchScope, prepare, siteOf, sitesOf } from './prepare';
import { publishResult } from './publish';
import { finish, type RunState, start } from './round';
import { run } from './run';
import { runScript } from './site';
import { checkPages } from './source';
import {
  isBranchOf,
  jobsTask,
  otherSites,
  type PreparedTask,
  preparedTaskSchema,
  prefixOf,
  syncTask,
  type Task,
  taskSchema,
} from './task';
import { callTools } from './tools';

const help = `Usage: fumadocs-factory <command>, in the folder of factory.config.ts

  run [task.json]       let the agent do a task in this checkout

On the docs, agents can use these too:
  check                 load the config and all pages, and print what fails
  eval                  run a script from stdin, it can import the modules of the site

On a machine for the agent, like in GitHub Actions:
  prepare [task.json]   write a task for \`run\` to --out, with the files it may change
  publish <task.json> <result.json>
                        open a pull request with the result of \`run\`

For services that call the model themselves:
  start, tool, finish   what \`run\` does around the model, with JSON files

Tasks, the event of the CI job by default:
  --since <ref>         the changes since a commit, with uncommitted ones
  --issue <id>          an issue, or a ticket of another platform
  --request <text>      your own words
  --job <name>          a job, like \`upgrade\`, or \`sync\` for the last commit or --since
  --init                write the config, or make it load and review it

Options:
  --code <dir>          a repository with code of the docs, can be repeated (--since uses its commits)
  --model <id>          use another model than the config
  --out <file>          write the task or the result as JSON, or { "error": "why it failed" }
  --help, --version`;

/** other programs read the reason from `--out`, also when the other options are wrong */
function fail(error: unknown): never {
  let message = error instanceof Error ? error.message : String(error);
  if (error instanceof z.ZodError) message = z.prettifyError(error);
  console.error(message);
  const { out } = parseArgs({ strict: false, options: { out: { type: 'string' } } }).values;
  try {
    if (typeof out === 'string')
      writeFileSync(out, JSON.stringify({ error: stripVTControlCharacters(message) }));
  } catch {
    // `--out` can be a folder, the reason is on stderr already
  }
  process.exit(1);
}

function parse() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        since: { type: 'string' },
        issue: { type: 'string' },
        request: { type: 'string' },
        job: { type: 'string' },
        init: { type: 'boolean' },
        code: { type: 'string', multiple: true },
        model: { type: 'string' },
        out: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (error) {
    return fail(error);
  }
}

async function readJson(file: string | undefined): Promise<unknown> {
  if (!file) throw new Error(`a file is missing\n\n${help}`);
  const data: unknown = JSON.parse(await fs.readFile(file, 'utf8'));
  if (data && typeof data === 'object' && 'error' in data)
    throw new Error(`\`${file}\` is from a command that failed: ${String(data.error)}`);
  return data;
}

type Values = ReturnType<typeof parse>['values'];

async function readTask(
  { since, issue, request, job, init, code: dirs = [] }: Values,
  platforms: Platform[],
): Promise<Task | undefined> {
  // an empty one would leave the task to the event
  if ([since, issue, request, job].includes(''))
    throw new Error('`--since`, `--issue`, `--request` and `--job` need a value');
  // the same commit as in a workflow that is started by hand
  const from = since ?? (job === 'sync' ? 'HEAD~1' : undefined);
  const asked = from ? { from } : undefined;
  const code: NonNullable<Task['code']> = [];
  for (const dir of dirs) {
    const git = await openGit(dir);
    const repository = (await repositoryOf(git)) ?? path.basename(git.root);
    code.push({ repository, dir: git.root, range: asked });
  }
  const range = code.length > 0 ? undefined : asked;
  let task: Task | undefined;
  if (job === 'sync') task = { ...syncTask, range };
  else if (job) task = jobsTask([{ name: job }]);
  else if (init) task = { id: 'setup', title: 'Set up Fumadocs Factory', kind: 'init' };
  else if (request) task = { id: 'request', title: 'Update the docs', request, range };
  else if (since) task = { ...syncTask, range };
  else {
    const git = await openGit();
    const others = otherSites(siteOf(git), await sitesOf(git));
    for (const platform of platforms) task ??= await platform.task?.(issue, others);
    if (task?.cron) {
      const due = dueJobs(task.cron, (await loadConfig()).jobs);
      task = due.length > 0 ? jobsTask(due) : undefined;
    }
  }
  if (!task && issue) throw new Error(`no platform knows the issue \`${issue}\``);
  // the clones of what the platform names, it doesn't know their folders
  for (const item of task?.code ?? []) {
    const name = item.repository.toLowerCase();
    const clone = code.find(({ repository }) => repository.toLowerCase() === name);
    if (clone) clone.range = item.range;
    else code.push(item);
  }
  return task && { ...task, code };
}

/** a task that a platform can publish, with the pull request to continue on */
async function readPublishable(values: Values, platforms: Platform[]): Promise<Task | undefined> {
  // a run costs money, so this can't wait for `publish`
  if (!platforms.some((platform) => platform.publish))
    throw new Error('no platform can publish, pass one like `github()` to `cli()`');
  const git = await openGit();
  const task = await readTask(values, platforms);
  if (!task) return;
  const scope = branchScope(task.kind, siteOf(git), await sitesOf(git));
  // a comment on the pull request of another docs site asks nothing of this one, while one on the upgrade asks each docs site
  if (
    task.pull?.own &&
    !isBranchOf(task.pull.branch, scope) &&
    !task.pull.branch.startsWith(prefixOf('upgrade', ''))
  )
    return;
  if (!task.fork)
    for (const platform of platforms) task.pull ??= await platform.pull?.(prefixOf(task.id, scope));
  return task;
}

const noChange = 'the commits change no code, or `sync` is off, so there is nothing to do';

async function main(platforms: Platform[]): Promise<void> {
  const { values, positionals } = parse();
  // without anything to do, the file of an earlier command would look like the answer
  const write = async (data?: unknown) => {
    if (!values.out) return;
    if (data) await fs.writeFile(values.out, JSON.stringify(data));
    else await fs.rm(values.out, { force: true });
  };
  if (values.version) return console.log(packageJson.version);
  const [command, file, other] = positionals;
  if (values.help || !command) return console.log(help);
  const log = (message: string) => console.error(`- ${message}`);

  switch (command) {
    case 'prepare': {
      // a service can write the task, when its platform is on another machine
      const task = file
        ? taskSchema.parse(await readJson(file))
        : await readPublishable(values, platforms);
      if (!task) {
        await write();
        return console.log('the event asks for nothing');
      }
      const prepared = await prepare(task);
      if (!prepared) console.log(noChange);
      return write(prepared);
    }
    case 'run': {
      let task: PreparedTask | undefined;
      if (file) task = preparedTaskSchema.parse(await readJson(file));
      else {
        const asked = await readTask(values, platforms);
        if (!asked) throw new Error('say what to do with `--since`, `--issue` or `--request`');
        // nothing is published, so the edits belong to this checkout
        task = await prepare({ ...asked, pull: undefined, base: undefined });
      }
      if (!task) {
        await write();
        return console.log(noChange);
      }
      const result = await run(task, { model: values.model, log });
      await write(result);
      const { input, cached, output } = result.tokens;
      let files = '';
      for (const { path } of result.files) files += `\n- ${path}`;
      return console.log(
        `\n# ${result.title}\n\n${formatResult(result)}\n\nChanged files:${files || ' none'}\n\nTokens: ${input} in (${cached} cached), ${output} out.`,
      );
    }
    case 'eval':
      return runScript(await text(process.stdin));
    case 'check': {
      const { source = [] } = await loadConfig();
      const problems = await checkPages(source);
      if (problems) throw new Error(problems.trim());
      return console.log('found no problems');
    }
    case 'start':
      return write((await start(preparedTaskSchema.parse(await readJson(file)), log)).state);
    case 'tool': {
      const { ownTools } = (await readJson(file)) as RunState;
      const { calls, seconds } = (await readJson(other)) as ToolCalls;
      const late = new Error(`the tools took longer than ${seconds} seconds`);
      setTimeout(fail, seconds * 1000, late);
      return write(await callTools(ownTools, calls));
    }
    case 'finish':
      return write(
        await finish((await readJson(file)) as RunState, (await readJson(other)) as Answer, log),
      );
    case 'publish':
      return console.log(
        await publishResult(await readJson(file), await readJson(other), platforms),
      );
    default:
      throw new Error(`unknown command: ${command}\n\n${help}`);
  }
}

/**
 * The commands of `fumadocs-factory` with other platforms, for a script that a CI job calls in its place:
 *
 * ```ts
 * import { cli } from '@fumadocs/factory';
 * import { github } from '@fumadocs/factory/github';
 * import { slack } from './slack.ts';
 *
 * cli(github(), slack());
 * ```
 */
export function cli(...platforms: Platform[]): void {
  // with the commands that the agent started
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(130));
  // of a tool or a platform
  process.on('uncaughtException', fail);
  // nothing is left to run, but a promise of the site never settled
  process.once('beforeExit', () => fail('the site waits for something that never comes'));
  main(platforms).then(
    // a tool or the site can leave something open, like a connection
    () => process.stdout.write('', () => process.exit()),
    fail,
  );
}

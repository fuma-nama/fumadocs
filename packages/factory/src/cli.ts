import { writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import { parseArgs, stripVTControlCharacters } from 'node:util';
import { z } from 'zod';
import packageJson from '../package.json' with { type: 'json' };
import type { Answer, ToolCalls } from './agent';
import { loadConfig } from './config';
import { openDocs } from './docs';
import { openGit } from './git';
import { defuse } from './markdown';
import { formatResult, type Platform, publish } from './platform';
import { prepare } from './prepare';
import { finish, run, type RunState, start } from './run';
import {
  branchPrefix,
  type PreparedTask,
  preparedTaskSchema,
  resultSchema,
  type Task,
  taskSchema,
} from './task';
import { callTools } from './tools';

const help = `Usage: fumadocs-factory <command>, in the folder of factory.config.ts

  run [task.json]       let the agent do a task in this checkout
  check                 find broken links and pages that the sidebar misses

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
  --upgrade             update the Fumadocs packages, and migrate the site
  --init                write the docs conventions of the project into AGENTS.md

Options:
  --model <id>          use another model than the config
  --out <file>          write the task or the result as JSON, or { "error": "why it failed" }
  --help, --version`;

/** other programs read the reason from `--out`, also when the other options are wrong */
function fail(error: unknown): never {
  let message = error instanceof Error ? error.message : String(error);
  if (error instanceof z.ZodError) message = z.prettifyError(error);
  console.error(message);
  const { out } = parseArgs({ strict: false, options: { out: { type: 'string' } } }).values;
  if (typeof out === 'string')
    writeFileSync(out, JSON.stringify({ error: stripVTControlCharacters(message) }));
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
        upgrade: { type: 'boolean' },
        init: { type: 'boolean' },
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
  { since, issue, request, upgrade, init }: Values,
  platforms: Platform[],
): Promise<Task | undefined> {
  const range = since ? { from: since } : undefined;
  if (upgrade) return { id: 'upgrade', title: 'Upgrade Fumadocs', kind: 'upgrade' };
  if (init) return { id: 'setup', title: 'Set up Fumadocs Factory', kind: 'init' };
  if (request) return { id: 'request', title: 'Update the docs', request, range };
  if (since) return { id: 'changes', title: 'Update the docs for recent changes', range };
  let task: Task | undefined;
  for (const platform of platforms) task ??= await platform.task?.(issue);
  if (!task && issue) throw new Error(`no platform knows the issue \`${issue}\``);
  return task;
}

const noChange = 'the commits change no code, so there is nothing to do';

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
      let task: Task | undefined;
      // a service can write the task, when its platform is on another machine
      if (file) task = taskSchema.parse(await readJson(file));
      else {
        // a run costs money, so this can't wait for `publish`
        if (!platforms.some((platform) => platform.publish))
          throw new Error('no platform can publish, pass one like `github()` to `cli()`');
        task = await readTask(values, platforms);
        if (!task) {
          await write();
          return console.log('the event asks for nothing');
        }
        for (const platform of platforms)
          task.pull ??= await platform.pull?.(`${branchPrefix}${task.id}.`);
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
        task = await prepare({ ...asked, pull: undefined });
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
    case 'start':
      return write((await start(preparedTaskSchema.parse(await readJson(file)), log)).state);
    case 'tool': {
      const { ownTools } = (await readJson(file)) as RunState;
      const { calls, seconds } = (await readJson(other)) as ToolCalls;
      const late = new Error(`the tools took longer than ${seconds} seconds`);
      setTimeout(fail, seconds * 1000, late).unref();
      return write(await callTools(ownTools, calls));
    }
    case 'finish':
      return write(
        await finish((await readJson(file)) as RunState, (await readJson(other)) as Answer, log),
      );
    case 'publish': {
      const task = preparedTaskSchema.parse(await readJson(file));
      const result = resultSchema.parse(await readJson(other));
      const { url = 'Nothing was published.' } = await publish(task, result, platforms);
      return console.log(`# ${defuse(result.title)}\n\n${url}\n\n${defuse(formatResult(result))}`);
    }
    case 'check': {
      if (file) throw new Error(`\`check\` looks at all pages, it can't take \`${file}\``);
      // of the site, the output is only the problems
      const print = process.stdout.write.bind(process.stdout);
      process.stdout.write = process.stderr.write.bind(process.stderr);
      const { root } = await openGit();
      const problems = await (await openDocs(root, await loadConfig())).problems();
      for (const message of problems.keys()) print(`${message}\n`);
      if (problems.size > 0) process.exitCode = 1;
      return;
    }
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
  // of the site, the message alone doesn't say where it is from
  process.on('uncaughtException', (error) => {
    console.error(error);
    fail(error);
  });
  // Node.js ends without an error when nothing is left that can settle a promise
  process.on('beforeExit', () =>
    fail('the command never finished, something in the site or a platform waits forever'),
  );

  main(platforms).then(
    // what the site started when it loaded can still be open, like a connection
    () => process.exit(),
    fail,
  );
}

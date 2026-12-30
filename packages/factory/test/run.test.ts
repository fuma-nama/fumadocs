import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { json } from 'node:stream/consumers';
import type { ModelMessage } from 'ai';
import { convertArrayToReadableStream, MockLanguageModelV4 } from 'ai/test';
import { expect, onTestFinished, test, vi } from 'vitest';
import { delegate, notesFor, webSearch } from '@/agent';
import { manifests } from '@/packages';
import { prepare as prepareTask } from '@/prepare';
import { finish as finishRound, type RunState, start } from '@/round';
import { run } from '@/run';
import {
  isBranchOf,
  isSiteConfig,
  jobsTask,
  matches,
  otherSites,
  prefixOf,
  type Task,
} from '@/task';
import { callTools } from '@/tools';
import { config, createCode, createRepo, page, type Repo, source } from './utils';

/** a task that has something to do */
const prepare = async (task: Task) => (await prepareTask(task))!;

type Answer = string | { tool: string; input: object } | { stream: StreamPart[] };

type Part = { type: 'text' | 'reasoning'; text: string } | ReturnType<typeof call>;

const call = (toolCallId: string, toolName: string, input: object) => ({
  type: 'tool-call' as const,
  toolCallId,
  toolName,
  input: JSON.stringify(input),
});

type Prompt = MockLanguageModelV4['doStreamCalls'][number]['prompt'];

interface ModelOptions {
  modelId?: string;
  /** USD of each call */
  cost?: string;
  tokens?: (prompt: Prompt) => number;
  answer: (prompt: Prompt) => Part[] | { stream: StreamPart[] };
}

function createModel({ modelId, cost = '0', tokens = () => 10, answer }: ModelOptions) {
  return new MockLanguageModelV4({
    modelId,
    async doStream({ prompt, abortSignal }) {
      // `fetch` sends no request then
      abortSignal!.throwIfAborted();
      const total = tokens(prompt);
      const parts = answer(prompt);
      if ('stream' in parts) return { stream: convertArrayToReadableStream(parts.stream) };
      const stream: StreamPart[] = [];
      const id = '1';
      let isDone = true;
      for (const part of parts) {
        if (part.type === 'tool-call') {
          isDone = false;
          stream.push(part);
          continue;
        }
        stream.push({ type: `${part.type}-start`, id });
        stream.push({ type: `${part.type}-delta`, id, delta: part.text });
        stream.push({ type: `${part.type}-end`, id });
      }
      stream.push(finish(isDone ? 'stop' : 'tool-calls', total, cost));
      return { stream: convertArrayToReadableStream(stream) };
    },
  });
}

type StreamPart =
  Awaited<ReturnType<MockLanguageModelV4['doStream']>>['stream'] extends ReadableStream<infer T>
    ? T
    : never;

const finish = (unified: 'stop' | 'tool-calls' | 'error', total: number, cost: string) => ({
  type: 'finish' as const,
  finishReason: { unified, raw: undefined },
  usage: {
    inputTokens: { total, noCache: total - 2, cacheRead: 2, cacheWrite: 0 },
    outputTokens: { total: 5, text: 5, reasoning: 0 },
  },
  providerMetadata: { gateway: { cost } },
});

/** an answer that starts, and ends with `parts` */
const cut = (...parts: StreamPart[]): Answer => ({
  stream: [
    { type: 'text-start', id: '1' },
    { type: 'text-delta', id: '1', delta: 'I will' },
    ...parts,
  ],
});

/** answers the agent in order */
function script(answers: Answer[], cost?: string) {
  const prompts: string[] = [];
  const model = createModel({
    cost,
    answer(prompt) {
      const last = prompt.at(-1)!;
      let content = '';
      if (typeof last.content === 'string') content = last.content;
      else
        for (const part of last.content)
          content += 'text' in part ? part.text : JSON.stringify(part);
      prompts.push(content);
      const answer = answers.shift();
      if (answer === undefined) throw new Error(`no answer for: ${content}`);
      if (typeof answer === 'string') return [{ type: 'text', text: answer }];
      if ('stream' in answer) return answer;
      return [call(String(prompts.length), answer.tool, answer.input)];
    },
  });
  /** the system prompt, helpers get it too */
  const instructions = () => model.doStreamCalls[0].prompt[0].content;
  return { model, prompts, instructions };
}

/** the first check of every run */
const check = 'npx --no @fumadocs/factory check';

const decode = (content: string | null) => content && Buffer.from(content, 'base64').toString();

async function setup(options = '') {
  const repo = await createRepo({
    'AGENTS.md': 'Use short sentences.\n',
    'src/client.ts': 'export function createClient() {}\n',
    'site/factory.config.ts': config(options),
    'site/content/index.mdx': page('Home', 'Nothing about code.'),
    'site/content/client.mdx': page('Client', 'Call `createClient()`.'),
    'site/content/server.mdx': page('Server', 'Start it, then use createClient from the client.'),
  });
  const from = (await repo.git('rev-parse', 'HEAD')).trim();
  await repo.write({ 'src/client.ts': 'export function openClient() {}\n' });
  const head = await repo.commit('feat: rename createClient to openClient');
  const task: Task = { id: 'changes', title: 'Update the docs', range: { from, to: head } };
  return { repo, task, head };
}

const edit = (file: string, old_string: string, new_string: string): Answer => ({
  tool: 'edit',
  input: { file_path: `site/content/${file}`, old_string, new_string },
});
const bash = (command: string): Answer => ({ tool: 'bash', input: { command } });

function workspaceBuild(command: string) {
  vi.stubEnv('FUMADOCS_FACTORY_BUILD', command);
  onTestFinished(() => void vi.unstubAllEnvs());
}

/** the open pull request of an earlier run, `main` is checked out again */
async function openPull(
  repo: Repo,
  id: string,
  files: Record<string, string | null>,
  start = 'HEAD',
) {
  const branch = `docs-factory/${id}.1`;
  await repo.git('checkout', '-q', '-b', branch, start);
  await repo.write(files);
  const pull = { number: 3, branch, head: await repo.commit('docs: earlier run'), own: true };
  await repo.git('checkout', '-q', 'main');
  return pull;
}

/** replaces npm with a script that runs in the root of the repository */
async function writeNpm(repo: Repo, script: string) {
  await repo.write({ 'node_modules/.bin/npm': `#!/bin/sh\n${script}\n` });
  await fs.chmod('../node_modules/.bin/npm', 0o755);
}

const hosts = ['!**/.git*', '!**/.git*/**'];

test('edits the docs', async () => {
  const { repo, task, head } = await setup();
  // uncommitted work of the user
  await repo.write({ 'site/content/index.mdx': page('Home', 'Draft of the user.') });
  const { model, prompts } = script([
    bash('sed -i.bak s/createClient/openClient/ site/content/*.mdx && rm site/content/*.bak'),
    'Rename `createClient`\n\nUpdated two pages.',
  ]);
  const prepared = await prepare({ ...task, range: { from: 'HEAD~1', to: 'HEAD' } });
  expect(prepared).toEqual({
    ...task,
    base: head,
    files: ['site/content/**', ...hosts],
    site: 'site',
    branch: expect.stringMatching(/^docs-factory\/changes\.\w+$/),
    code: [],
    change: expect.stringContaining('+export function openClient'),
    target: 'main',
    draft: true,
    limits: { steps: 2000, minutes: 60, spend: 5 },
    schedule: {},
  });
  const result = await run(prepared, { model });

  expect(prompts[0]).toContain('+export function openClient');
  expect(result).toMatchObject({
    title: 'Rename `createClient`',
    summary: 'Updated two pages.',
    incomplete: false,
    checks: [{ name: check }],
    tokens: { input: 20, cached: 4, output: 10 },
  });
  expect(result.files.map(({ path, content }) => [path, decode(content)])).toEqual([
    ['site/content/client.mdx', page('Client', 'Call `openClient()`.')],
    ['site/content/server.mdx', page('Server', 'Start it, then use openClient from the client.')],
  ]);
  expect(JSON.stringify(model.doStreamCalls[0].prompt)).toContain('Use short sentences.');
  expect(await repo.git('status', '--short')).toBe(
    ' M site/content/client.mdx\n M site/content/index.mdx\n M site/content/server.mdx\n',
  );
});

test('no docs to change', async () => {
  const { repo, task, head } = await setup();
  const { model } = script(['Nothing to update, the function is internal.']);
  expect(await run(await prepare(task), { model })).toMatchObject({
    files: [],
    checks: [],
    summary: 'Nothing to update, the function is internal.',
  });

  // a reply shows no title
  const answer = 'The change is a refactor.\n\nI checked the pages about clients.';
  const { model: long } = script([answer]);
  expect(await run(await prepare(task), { model: long })).toMatchObject({ summary: answer });

  // without a run when only the docs changed
  await repo.write({ 'site/content/index.mdx': page('Home') });
  await repo.commit('docs: shorten');
  expect(await prepare({ ...task, range: { from: head } })).toBeUndefined();
  // settings of the user
  await repo.git('config', 'diff.noprefix', 'true');
  expect(await prepare(task)).toBeDefined();
});

test('checks go back to the agent, and into the result when they keep failing', async () => {
  // a check can write files too
  const command = 'echo a >> next-env.d.ts; cat nope.txt';
  const { task } = await setup(`checks: ['${command}']`);
  const { model, prompts } = script([
    edit('client.mdx', 'Call', 'Then call'),
    '**Title:** docs: A\n\nB',
    edit('client.mdx', 'Then', 'Now'),
    'Done.',
    'These failures\n\nexisted before my edits.',
  ]);
  const result = await run(await prepare(task), { model });
  // it stops after a round without edits, and the first answer describes all of them
  expect(prompts).toHaveLength(5);
  expect(prompts[2]).toContain('nope.txt');
  expect(result).toMatchObject({
    title: 'A',
    summary: 'B',
    leftOut: [],
    incomplete: false,
    checks: [
      { name: check },
      { name: command, output: expect.stringMatching(/nope\.txt[\s\S]*exit code 1/) },
    ],
  });
  expect(result.files.map((file) => file.path)).toEqual(['site/content/client.mdx']);
});

test('an answer that ends early without edits after a failed check is incomplete', async () => {
  const { task } = await setup(`checks: ['exit 1']`);
  const { model } = script([
    edit('client.mdx', 'Call', 'Then call'),
    'A\n\nB',
    { stream: [finish('stop', 10, '0')] },
  ]);
  expect(await run(await prepare(task), { model })).toMatchObject({
    title: 'A',
    summary: 'B',
    incomplete: true,
  });
});

test('edits of other files are never part of the result', async () => {
  const { task } = await setup();
  const { model, prompts } = script([
    bash('echo a >> src/client.ts; echo a >> AGENTS.md; echo a >> site/content/client.mdx'),
    'A\n\nB',
    bash('git checkout src'),
    'A\n\nB',
    'A\n\nB',
  ]);
  const { files, leftOut } = await run(await prepare(task), { model });
  expect(prompts[2]).toContain("the task can't change them:\n\n- AGENTS.md\n- src/client.ts\n");
  expect(files.map((file) => file.path)).toEqual(['site/content/client.mdx']);
  expect(leftOut).toEqual(['AGENTS.md']);
});

test('names some of many files that the task cannot change', async () => {
  const { task } = await setup();
  const { model, prompts } = script([
    bash('for i in $(seq 1000 1200); do touch $(printf %0200d $i).txt; done'),
    'A\n\nB',
    'A\n\nB',
  ]);
  const { leftOut } = await run(await prepare(task), { model });
  expect(prompts[2].length).toBeLessThan(25_000);
  expect(leftOut).toHaveLength(100);
});

test('ignored files start no run, and are never edited', async () => {
  const { repo, head } = await setup(
    "include: ['src/**'], ignore: ['src/api.ts', '**/server.mdx']",
  );
  await repo.write({
    'src/api.ts': 'export {};\n',
    'lib/dist/index.js': '',
    'lib/.next/a.js': '',
    'lib/tsconfig.tsbuildinfo': '',
  });
  await repo.commit('chore: build');
  const task: Task = { id: 'changes', title: 'Update the docs', range: { from: head } };
  expect(await prepare(task)).toBeUndefined();

  const { model, instructions } = script([
    bash('for f in src/api.ts src/client.ts site/content/server.mdx; do echo a >> $f; done'),
    'A\n\nB',
    'A\n\nB',
  ]);
  const asked = await prepare({ id: 'request', title: 'Update', request: 'Do it' });
  const { files, leftOut } = await run(asked, { model });
  expect(instructions()).toContain('- src/**\n- !src/api.ts\n- !**/server.mdx\n');
  expect(files.map((file) => file.path)).toEqual(['src/client.ts']);
  expect(leftOut).toEqual(['site/content/server.mdx', 'src/api.ts']);

  const { files: allowed } = await prepare({ id: 'upgrade', title: 'Upgrade', kind: 'upgrade' });
  // last, so that `ignore` can't drop the new versions
  expect(allowed).toEqual([
    'src/**',
    'site/**',
    '!src/api.ts',
    '!**/server.mdx',
    ...manifests,
    ...hosts,
  ]);
});

test('`ignore` decides after `include`', async () => {
  const { repo, head } = await setup(
    `include: ['site/content/**', '!site/content/generated/**'], ignore: ['site/content/generated/**']`,
  );
  await repo.write({ 'site/content/generated/a.mdx': page('A') });
  await repo.commit('chore: generate');
  const range = { from: head, to: 'HEAD' };
  expect(await prepareTask({ id: 'changes', title: 'Update', range })).toBeUndefined();
  // without changes, what the task asks for is still to do
  for (const kind of ['upgrade', 'init'] as const)
    expect(await prepareTask({ id: kind, title: 'Do it', kind, range })).toBeDefined();
});

test('paths of files and folders, and globs', () => {
  const file = 'apps/docs/app/[lang]/(home)/[[...slug]]/page.tsx';
  for (const entry of [
    '.',
    './',
    'apps/docs',
    'apps/docs/',
    './apps/docs',
    'apps/*/app/',
    'apps/docs/app/[lang]/**',
    'apps/docs/app/**/(home)/**',
    '**/[[...slug]]/*.{ts,tsx}',
    'apps/!(web|api)/**',
    './**/*.tsx',
  ]) {
    expect([entry, matches(file, [entry])]).toEqual([entry, true]);
    expect([entry, matches(file, ['**/*', `!${entry}`])]).toEqual([entry, false]);
  }
  for (const entry of ['', '!', 'apps/doc', 'docs/', 'apps/*', '**/[a-z]age.tsx', '../apps'])
    expect([entry, matches(file, [entry])]).toEqual([entry, false]);
});

test('the last match decides which files a task can change', () => {
  const files = ['!(lib)/**', '!src/api', 'src/api/index.ts'];
  expect(matches('src/client.ts', files)).toBe(true);
  expect(matches('lib/client.ts', files)).toBe(false);
  expect(matches('src/api/types.ts', files)).toBe(false);
  expect(matches('src/api/index.ts', files)).toBe(true);
});

test('only the files of `include` can change, and never those of the host', async () => {
  const { task } = await setup("include: ['site/**', '**/.gitlab-ci.yml']");
  const { files } = await prepare(task);
  for (const [file, allowed] of [
    ['site/components/demo.tsx', true],
    ['src/client.ts', false],
    ['site/.gitlab-ci.yml', false],
    ['site/.github/workflows/ci.yml', false],
  ] as const)
    expect([file, matches(file, files)]).toEqual([file, allowed]);
});

test('what only a check wrote is no edit, unless the task changed the file before', async () => {
  const { repo } = await setup("checks: ['echo >> package.json; echo >> lib.lock']");
  await repo.write({ 'site/package.json': '{ "type": "module", "private": true }\n' });
  const { model } = script([
    { tool: 'write', input: { file_path: 'site/AGENTS.md', content: '## Writing docs\n' } },
    'A\n\nB',
  ]);
  const task = await prepare({ id: 'setup', title: 'Set up', kind: 'init' });
  const { files } = await run({ ...task, files: ['site/**'] }, { model });
  expect(files.map((file) => file.path)).toEqual(['site/AGENTS.md', 'site/package.json']);
});

test('plugins add to the config, and the last match decides', async () => {
  const { task } = await setup(`
    plugins: [
      { ignore: ['site/content/server.mdx'], checks: ['exit 1'] },
      { include: ['README.md'] },
    ],
    ignore: ['site/content/index.mdx'],
    checks: ['true'],
  `);
  const { files } = await prepare(task);
  expect(files).toEqual([
    'README.md',
    'site/content/**',
    '!site/content/server.mdx',
    '!site/content/index.mdx',
    ...hosts,
  ]);
  const { model } = script([edit('client.mdx', 'Call', 'Now call'), 'A\n\nB', 'A\n\nB']);
  const { checks } = await run(await prepare(task), { model });
  expect(checks.map(({ name, output }) => [name, Boolean(output)])).toEqual([
    [check, false],
    ['exit 1', true],
    ['true', false],
  ]);
});

test('the limits are those of the whole run', async () => {
  const { task } = await setup(`checks: ['exit 1'], limits: { steps: 3 }`);
  const { model, prompts } = script([
    edit('client.mdx', 'Call', 'Now call'),
    'A\n\nB',
    edit('client.mdx', 'Now call', 'Then call'),
    'never asked',
  ]);
  const result = await run(await prepare(task), { model });
  expect(prompts).toHaveLength(3);
  expect(result.incomplete).toBe(true);

  const { model: slow } = script([bash('echo a >> site/content/client.mdx; sleep 20'), 'A\n\nB']);
  const prepared = await prepare(task);
  const late = await run(
    { ...prepared, limits: { ...prepared.limits, minutes: 0.02 } },
    { model: slow },
  );
  expect(late).toMatchObject({ incomplete: true, summary: 'The run reached `limits.minutes`.' });
  expect(late.files).toHaveLength(1);
});

test('the call that reaches the spending limit is the last one', async () => {
  const { task } = await setup(`checks: ['exit 1'], limits: { spend: 0.5 }`);
  const answers = [
    edit('client.mdx', 'Call', 'Now call'),
    'A\n\nB',
    edit('client.mdx', 'Now call', 'Then call'),
    'never asked',
  ];
  const { model, prompts } = script(answers, '0.2');
  const result = await run(await prepare(task), { model });
  expect(prompts).toHaveLength(3);
  expect(result).toMatchObject({ incomplete: true, title: 'A' });
});

test.each(['steps: 2', 'spend: 0.4'])(
  'the answer that reaches a limit can finish the work, with `%s`',
  async (limits) => {
    const { task } = await setup(`limits: { ${limits} }`);
    const { model } = script([edit('client.mdx', 'Call', 'Now call'), 'A\n\nB'], '0.2');
    expect(await run(await prepare(task), { model })).toMatchObject({
      incomplete: false,
      title: 'A',
      summary: 'B',
    });
  },
);

test('delegates parts of the work to other agents, within the limits of the run', async () => {
  const { repo, task } = await setup();
  const files = ['client.mdx', 'server.mdx'];
  const prompts: Prompt[] = [];
  const model = createModel({
    cost: '0.1',
    answer(prompt) {
      prompts.push(prompt);
      const [, first, ...rest] = prompt;
      const [{ text }] = first.content as { text: string }[];
      const file = files.find((file) => text.endsWith(`\n\n${file}`));
      if (rest.length > 0) return [{ type: 'text', text: `Fix ${file ?? 'both'}\n\nDone.` }];
      if (!file) return [call('1', delegate.name, { tasks: files })];
      return [call('1', 'write', { file_path: `site/content/${file}`, content: page(file) })];
    },
  });
  const prepared = await prepare(task);
  const result = await run(prepared, { model });
  expect(result).toMatchObject({ title: 'Fix both', incomplete: false });
  expect(result.files.map(({ path }) => path)).toEqual(files.map((file) => `site/content/${file}`));
  expect(prompts.at(-1)!.at(-1)).toMatchObject({
    content: [
      {
        output: {
          value: '# Task 1\n\nFix client.mdx\n\nDone.\n\n# Task 2\n\nFix server.mdx\n\nDone.',
        },
      },
    ],
  });
  // the others know the files too, but can't delegate
  for (const [system] of prompts) expect(system.content).toContain('- site/content/**');
  const offered: boolean[] = [];
  for (const { tools } of model.doStreamCalls)
    offered.push(tools!.some(({ name }) => name === delegate.name));
  expect(offered).toEqual([true, false, false, false, false, true]);

  await repo.git('checkout', '--', '.');
  const spend = { ...prepared, limits: { ...prepared.limits, spend: 0.2 } };
  expect(await run(spend, { model })).toMatchObject({
    incomplete: true,
    summary: 'The run reached `limits.spend`.',
  });
});

test('only models of AI Gateway search the web, unless the config takes it away', async () => {
  const { task } = await setup(`
    agent(settings) {
      const { web_search, ...tools } = settings.tools;
      return process.env.TEST_NO_SEARCH ? { ...settings, tools } : settings;
    },
  `);
  const prepared = await prepare(task);
  onTestFinished(() => void vi.unstubAllEnvs());
  const hasSearch = async (provider: string) => {
    const { model } = script(['Nothing to do.']);
    await run(prepared, { model: Object.assign(model, { provider }) });
    return !!model.doStreamCalls[0].tools!.find(({ name }) => name === webSearch.name);
  };
  expect(await hasSearch('acme')).toBe(false);
  expect(await hasSearch('gateway')).toBe(true);
  vi.stubEnv('TEST_NO_SEARCH', 'true');
  expect(await hasSearch('gateway')).toBe(false);
});

test('looks things up in the sources of the config and its plugins', async () => {
  const { task } = await setup(`
    knowledge: {
      web: false,
      tickets: {
        description: 'Bugs, like \`T-42\`.',
        tickets: { 'T-42': { title: 'Rename the client' } },
        search({ query }) { return Response.json({ query, ids: Object.keys(this.tickets) }); },
        read(id) { return this.tickets[id] ?? new Response('', { status: 404 }); },
      },
    },
    plugins: [{
      name: 'wiki',
      knowledge: {
        wiki: { description: 'Decisions.', read: () => 'a'.repeat(40_000) },
        tickets: { description: 'Old bugs.', search: () => 'old', read: () => 'old' },
      },
    }],
  `);
  const { model, prompts } = script([
    { tool: 'search_tickets', input: { query: 'client' } },
    { tool: 'read_tickets', input: { target: 'T-42' } },
    { tool: 'read_tickets', input: { target: 'T-1' } },
    { tool: 'read_wiki', input: { target: 'a' } },
    'Nothing to do.',
  ]);
  await run(await prepare(task), { model: Object.assign(model, { provider: 'gateway' }) });
  expect(prompts[1]).toContain(JSON.stringify('{"query":"client","ids":["T-42"]}'));
  expect(prompts[2]).toContain(JSON.stringify('{"title":"Rename the client"}'));
  expect(prompts[3]).toContain('it answered with the status 404');
  expect(prompts[4]).toContain('[10000 characters left out]');
  const names: string[] = [];
  for (const { name } of model.doStreamCalls[0].tools!) names.push(name);
  // the list is without the web, and the wiki has nothing to search
  expect(names).toEqual([
    ...['bash', 'read', 'edit', 'write'],
    ...['read_wiki', 'search_tickets', 'read_tickets', delegate.name],
  ]);
});

test('hooks of plugins write files that the agent leaves alone', async () => {
  const { task } = await setup(`
    ignore: ['site/content/api', '**/*.de.mdx'],
    checks: ['test -f content/client.de.mdx'],
    plugins: [
      {
        name: 'api',
        async beforeAgent({ changed, exec }) {
          if (!changed('src/**')) return;
          await exec('mkdir content/api && echo "# API" > content/api/client.mdx && echo > ../stray');
        },
      },
      {
        name: 'translate',
        async afterAgent({ changed, exec }) {
          if (changed('site/content/server.mdx')) throw new Error('changed another page');
          if (!changed('site/content/client.mdx')) return;
          await exec('! grep broken content/client.mdx');
          await exec('sed s/Call/Rufe/ content/client.mdx > content/client.de.mdx; echo > ../log');
        },
      },
    ],
  `);
  const { model, prompts } = script([
    { tool: 'bash', input: { command: 'cat site/content/api/client.mdx' } },
    edit('client.mdx', 'createClient', 'broken'),
    'Rename the client\n\nDone.',
    edit('client.mdx', 'broken', 'openClient'),
    'Rename the client\n\nDone.',
  ]);
  const prepared = await prepare(task);
  expect(prepared.generated).toContain('**/*.de.mdx');
  const { files, checks, leftOut } = await run(prepared, { model });
  expect(prompts[1]).toContain('# API');
  expect(prompts[3]).toContain('The check `translate` fails');
  const contents: Record<string, string | null> = {};
  for (const { path, content } of files) contents[path] = decode(content);
  expect(contents).toEqual({
    'site/content/api/client.mdx': '# API\n',
    'site/content/client.de.mdx': expect.stringContaining('Rufe `openClient()`.'),
    'site/content/client.mdx': expect.stringContaining('Call `openClient()`.'),
  });
  expect(leftOut).toEqual(['stray', 'log']);
  expect(checks).toEqual([
    { name: 'translate' },
    { name: check },
    { name: 'test -f content/client.de.mdx' },
  ]);
});

test('the agent can only undo its edits of a file that a hook wrote and the config ignores', async () => {
  const { task } = await setup(`
    ignore: ['site/content/api'],
    plugins: [
      {
        name: 'api',
        beforeAgent: async ({ exec }) =>
          void (await exec('mkdir content/api && echo "# API" > content/api/client.mdx')),
      },
      {
        name: 'index',
        async beforeAgent({ changed, exec }) {
          if (changed('site/content/api')) await exec('echo "- client" > content/api/index.mdx');
        },
      },
    ],
  `);
  const prepared = await prepare(task);
  const overwrite = bash('echo mine > site/content/api/client.mdx');
  const { model, prompts } = script([
    overwrite,
    'Edit\n\nDone.',
    bash('echo "# API" > site/content/api/client.mdx'),
    'Edit\n\nDone.',
  ]);
  const { files, leftOut } = await run(prepared, { model });
  expect(prompts[2]).toContain('- site/content/api/client.mdx');
  expect(leftOut).toEqual([]);
  const contents: Record<string, string | null> = {};
  for (const { path, content } of files) contents[path] = decode(content);
  expect(contents).toEqual({
    'site/content/api/client.mdx': '# API\n',
    'site/content/api/index.mdx': '- client\n',
  });
});

test('the agent can restore a file that a hook wrote after its edits', async () => {
  const { task } = await setup(`
    ignore: ['site/content/api'],
    plugins: [
      {
        name: 'api',
        afterAgent: async ({ exec }) =>
          void (await exec('mkdir -p content/api; [ -f content/api/a.mdx ] || echo "# API" > content/api/a.mdx')),
      },
    ],
    checks: ['! grep -q broken content/index.mdx'],
  `);
  const { model, prompts } = script([
    bash('echo broken > site/content/index.mdx'),
    'Edit\n\nDone.',
    bash('echo fine > site/content/index.mdx; echo mine > site/content/api/a.mdx'),
    'Edit\n\nDone.',
    bash('echo "# API" > site/content/api/a.mdx'),
    'Edit\n\nDone.',
  ]);
  const { files, leftOut } = await run(await prepare(task), { model });
  expect(prompts[4]).toContain('- site/content/api/a.mdx');
  expect(leftOut).toEqual([]);
  expect(files.map(({ path }) => path)).toEqual([
    'site/content/api/a.mdx',
    'site/content/index.mdx',
  ]);
});

test('hooks see uncommitted changes, and fail without a message', async () => {
  const { repo } = await setup(`
    plugins: [
      {
        name: 'api',
        beforeAgent({ changed }) {
          if (changed('src/client.ts')) throw '';
        },
      },
    ],
  `);
  const task = { id: 'changes', title: 'Update the docs', range: { from: 'HEAD' } };
  await repo.write({ 'src/client.ts': 'export function connect() {}\n' });
  const { model } = script(['Nothing to do.']);
  const prepared = await prepare(task);
  // the pull request links to it
  expect(prepared.range?.to).toBe((await repo.git('rev-parse', 'HEAD')).trim());
  await expect(run(prepared, { model })).rejects.toThrow('without a message');
});

test('hooks have work after an agent without edits, unless it answered a question', async () => {
  const { task } = await setup(`
    ignore: ['site/public'],
    checks: ['test -f public/shot.webp'],
    plugins: [
      {
        name: 'shots',
        beforeAgent: async ({ exec }) => void (await exec('mkdir public && echo > public/api.json')),
        async afterAgent({ changed, exec }) {
          if (changed('src')) await exec('mkdir -p public && echo > public/shot.webp');
        },
      },
    ],
  `);
  const nothing = () => ({ model: script(['Nothing to do.']).model });
  const prepared = await prepare(task);
  const { files, checks, summary } = await run(prepared, nothing());
  expect(summary).toBe('Nothing to do.');
  expect(files.map((file) => file.path)).toEqual(['site/public/api.json', 'site/public/shot.webp']);
  expect(checks).toEqual([
    { name: 'shots' },
    { name: check },
    { name: 'test -f public/shot.webp' },
  ]);
  const thread = 'https://github.com/a/b/issues/3';
  await fs.rm('public', { recursive: true });
  expect((await run({ ...prepared, thread }, nothing())).files).toEqual(files);
  await fs.rm('public', { recursive: true });
  const question = await run({ ...prepared, thread, range: undefined }, nothing());
  expect(question).toMatchObject({ files: [], checks: [] });
});

test('translates with General Translation', async () => {
  const { repo, task } = await setup(`plugins: [generalTranslation()]`);
  const configFile = 'site/factory.config.ts';
  await repo.write({
    [configFile]: `import { generalTranslation } from '${path.resolve(import.meta.dirname, '../dist/plugins.js')}';\n${await repo.read(configFile)}`,
    'site/gt.config.json': JSON.stringify({ defaultLocale: 'en', locales: ['en', 'ja', 'zh-TW'] }),
    // the CLI of General Translation
    'node_modules/.bin/npx': `#!/bin/sh
if [ "$1 $2" = "gt translate" ]; then
  for locale in ja zh-TW; do cp content/client.mdx content/client.$locale.mdx; done
  echo {} > gt-lock.json
fi
`,
  });
  await repo.commit('chore: translate');
  const prepared = await prepare(task);
  // English is the source
  expect(prepared.generated).not.toContain('**/*.en.*');
  const { model } = script([
    edit('client.mdx', 'createClient', 'openClient'),
    'Rename the client\n\nDone.',
  ]);
  const { files } = await run(prepared, { model });
  expect(files.map((file) => file.path)).toEqual([
    'site/content/client.ja.mdx',
    'site/content/client.mdx',
    'site/content/client.zh-TW.mdx',
    'site/gt-lock.json',
  ]);
});

test('a hook before the agent that fails ends the run', async () => {
  const { task } = await setup(
    `plugins: [{ name: 'api', beforeAgent: ({ exec }) => exec('echo no schema; exit 3') }]`,
  );
  const { model, prompts } = script([]);
  await expect(run(await prepare(task), { model })).rejects.toThrow(/exit code 3\s+no schema/);
  expect(prompts).toEqual([]);
});

test('does a job of the config', async () => {
  await setup(`
    jobs: {
      upgrade: false,
      feedback: {
        every: 1000,
        async task({ since }) {
          return { prompt: 'Fix what readers report.', data: [{ since, text: 'typo' }] };
        },
      },
      quiet: { task() {} },
    }
  `);
  const since = '2026-01-01T00:00:00.000Z';
  const prepared = await prepare(jobsTask([{ name: 'feedback', since }]));
  expect(prepared.schedule).toEqual({ feedback: 1000, quiet: null });
  const { model, prompts } = script(['Nothing to do.']);
  await run(prepared, { model });
  expect(prompts[0]).toContain('Fix what readers report.');
  expect(prompts[0]).toContain(`> ${JSON.stringify([{ since, text: 'typo' }])}`);
  expect(await run(await prepare(jobsTask([{ name: 'quiet' }])), { model })).toMatchObject({
    summary: 'Everything is up to date.',
  });
});

test('a source needs a name that providers accept', async () => {
  const { task } = await setup(`knowledge: { 'my tickets': { description: '', read: () => '' } },`);
  await expect(run(await prepare(task), { model: script([]).model })).rejects.toThrow(
    "`my tickets` can't be the name of a knowledge source",
  );
});

test('a model of AI Gateway can search the web', async () => {
  const { task } = await setup(
    `agent: (settings) => ({ ...settings, model: 'acme/other', providerOptions: { gateway: { only: ['acme'] } } })`,
  );
  const query = 'Which Node.js versions does pnpm 12 support?';
  const id = { toolCallId: '1', toolName: webSearch.name };
  const found = { results: [{ url: 'https://pnpm.io', excerpts: ['Node.js 22'] }] };
  const asked = {
    type: 'tool-call',
    ...id,
    input: JSON.stringify({ objective: query }),
    providerExecuted: true,
  };
  const searches = [
    [asked, { type: 'tool-result', ...id, result: found }],
    [asked, { type: 'tool-result', ...id, result: { error: 'rate_limit' }, isError: true }],
  ];
  const { type: _, ...end } = finish('stop', 10, '0.1');
  const answers = [
    [call('1', webSearch.name, { query }), call('2', webSearch.name, { query })],
    [
      { type: 'text-start', id: '1' },
      { type: 'text-delta', id: '1', delta: 'Nothing to do.' },
    ],
  ];
  const prompts: unknown[] = [];
  const hosts: unknown[] = [];
  const models: unknown[] = [];
  const server = createServer(async (request, response) => {
    const { prompt, providerOptions } = (await json(request)) as {
      prompt: unknown[];
      providerOptions: unknown;
    };
    hosts.push(providerOptions);
    models.push(request.headers['ai-language-model-id']);
    if (request.headers['ai-language-model-streaming'] !== 'true') {
      expect(JSON.stringify(prompt)).toContain(query);
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ ...end, content: searches.shift(), warnings: [] }));
      return;
    }
    prompts.push(prompt.at(-1));
    response.setHeader('content-type', 'text/event-stream');
    for (const part of [...answers.shift()!, finish('stop', 10, '0.1')])
      response.write(`data: ${JSON.stringify(part)}\n\n`);
    response.end();
  }).listen(0, '127.0.0.1');
  onTestFinished(() => {
    server.close();
    vi.unstubAllEnvs();
    delete globalThis.AI_SDK_DEFAULT_PROVIDER;
  });
  await once(server, 'listening');
  vi.stubEnv('AI_GATEWAY_API_KEY', 'test');
  vi.stubEnv('AI_GATEWAY_BASE_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  const { summary, tokens } = await run(await prepare(task), { model: 'acme/model' });
  expect(summary).toBe('Nothing to do.');
  expect(prompts[1]).toMatchObject({
    content: [
      { output: { type: 'text', value: JSON.stringify(found.results) } },
      { output: { type: 'error-text', value: 'Error: the search failed' } },
    ],
  });
  // two answers and two searches
  expect(tokens.input).toBe(40);
  expect(models).toEqual(Array(4).fill('acme/other'));
  // the searches go to the same hosts
  expect(hosts).toEqual(Array(4).fill({ gateway: { only: ['acme'] } }));
});

test('the limits hold for an agent of the config', async () => {
  const { repo, task } = await setup();
  await repo.write({
    'site/factory.config.ts': `
import { isStepCount } from 'ai';
${config(`limits: { spend: 0.5, steps: undefined },
  agent: (settings) => ({ ...settings, stopWhen: isStepCount(200) })`)}`,
  });
  const prepared = await prepare(task);
  expect(prepared.limits).toEqual({ steps: 2000, minutes: 60, spend: 0.5 });
  const answers = [
    edit('client.mdx', 'Call', 'Now call'),
    bash('true'),
    edit('client.mdx', 'Now call', 'Then call'),
    'never asked',
  ];
  const { model, prompts } = script(answers, '0.2');
  const result = await run(prepared, { model });
  expect(prompts).toHaveLength(3);
  expect(result).toMatchObject({ incomplete: true, summary: 'The run reached `limits.spend`.' });
  // with the edit of the last call
  expect(decode(result.files[0].content)).toContain('Then call');

  // without edits, only an issue gets an answer, and the next run looks at the commits again
  const summary = 'The run reached `limits.steps`.';
  const early = { ...prepared, limits: { ...prepared.limits, steps: 1 } };
  const read = () => script([bash('true'), 'never asked']).model;
  await expect(run(early, { model: read() })).rejects.toThrow(summary);
  const thread = 'https://github.com/acme/docs/issues/12';
  expect(await run({ ...early, thread }, { model: read() })).toMatchObject({
    files: [],
    incomplete: true,
    summary,
  });
});

test('a tool that waits forever ends with the time of the run', async () => {
  const { repo, task } = await setup();
  await repo.write({
    'site/factory.config.ts': `
import { jsonSchema, tool } from 'ai';
${config(`tools: () => (process.env.TEST_WAIT ? new Promise(() => {}) : { wait: tool({
  inputSchema: jsonSchema({ type: 'object' }),
  execute: () => new Promise(() => {}),
}) })`)}`,
  });
  const prepared = await prepare(task);
  const late = { ...prepared, limits: { ...prepared.limits, minutes: 0.03 } };
  const { model } = script([
    edit('client.mdx', 'Call', 'Now call'),
    { tool: 'wait', input: {} },
    'never asked',
  ]);
  const result = await run(late, { model });
  expect(result).toMatchObject({ incomplete: true, summary: 'The run reached `limits.minutes`.' });
  expect(result.files).toHaveLength(1);

  vi.stubEnv('TEST_WAIT', '1');
  onTestFinished(() => void vi.unstubAllEnvs());
  await expect(run(late, { model })).rejects.toThrow('The run reached `limits.minutes`.');
});

test.each([
  ['limits: { spend: 0 }', {}, '"spend"'],
  ['limits: { spent: 1 }', {}, '"spent"'],
  ['', { id: 'ENG 3/x' }, 'expected up to 80 letters'],
])('a wrong task fails before the agent starts: %s %o', async (options, changes, message) => {
  const { task } = await setup(options);
  await expect(prepare({ ...task, ...changes })).rejects.toThrow(message);
});

test('checks end with the time of the run', async () => {
  const { task } = await setup("checks: ['sleep 20', 'sleep 30']");
  const { model } = script([edit('client.mdx', 'Call', 'Now call'), 'A\n\nB']);
  const prepared = await prepare(task);
  const started = performance.now();
  const result = await run(
    { ...prepared, limits: { ...prepared.limits, minutes: 0.05 } },
    { model },
  );
  expect(performance.now() - started).toBeLessThan(10_000);
  expect(result).toMatchObject({
    incomplete: true,
    files: [{ path: 'site/content/client.mdx' }],
    checks: [
      { name: check },
      { name: 'sleep 20', output: expect.stringContaining('the time of the run was up') },
      // it was asked for, so a reviewer hears that it didn't run
      { name: 'sleep 30', output: expect.stringContaining('the time of the run was up') },
    ],
  });
});

test.each([
  ['medium', ''],
  ['high', 'agent: (settings) => ({ ...settings, reasoning: "high" })'],
])('models reason at %s effort with the config %s', async (effort, options) => {
  const { task } = await setup(options);
  const { model } = script(['Nothing to do.']);
  await run(await prepare(task), { model });
  expect(model.doStreamCalls[0].reasoning).toBe(effort);
});

test('a model without an effort setting warns of nothing, other warnings stay', async () => {
  const { task } = await setup();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => {});
  const other = { type: 'other' as const, message: 'The model is old.' };
  const { model } = script([
    {
      stream: [
        {
          type: 'stream-start',
          warnings: [
            { type: 'unsupported', feature: 'reasoning' },
            { type: 'compatibility', feature: 'reasoning' },
            other,
          ],
        },
        { type: 'text-start', id: '1' },
        { type: 'text-delta', id: '1', delta: 'Nothing to do.' },
        { type: 'text-end', id: '1' },
        finish('stop', 10, '0'),
      ],
    },
  ]);
  await run(await prepare(task), { model });
  expect(emit.mock.calls).toEqual([]);
  expect(warn.mock.calls).toEqual([['AI SDK:', other]]);
  vi.restoreAllMocks();
});

test('the tools of plugins open once', async () => {
  const { repo, task } = await setup();
  await repo.write({
    'site/factory.config.ts': `
import fs from 'node:fs';
${config(`plugins: [{ async tools() { fs.appendFileSync('../opened', 'a'); return {}; } }]`)}`,
  });
  const { model } = script([edit('client.mdx', 'Call', 'Now call'), 'A\n\nB']);
  await run(await prepare(task), { model });
  expect(await repo.read('opened')).toBe('a');
});

test('scripts of the agent can read the site, and a page that it breaks goes back', async () => {
  const { repo, task } = await setup();
  const { model, prompts } = script([
    bash(`cd site && npx --no @fumadocs/factory eval <<'END'
import config from './factory.config';
const page = config.source.getPageByUrl('/docs/client') as any;
console.log(await page.data.getText('raw'));
END`),
    edit('index.mdx', 'Nothing', '<Callout> Nothing'),
    'A\n\nB',
    edit('index.mdx', '<Callout> ', ''),
    edit('index.mdx', 'Nothing', 'Not much'),
    'A\n\nB',
  ]);
  const { files, checks } = await run(await prepare(task), { model });
  expect(prompts[1]).toContain('Call `createClient()`.');
  expect(prompts[3]).toMatch(/check` fails:[^]*content\/index\.mdx: [^]*Callout/);
  expect(files).toHaveLength(1);
  expect(checks).toEqual([{ name: check }]);
  expect(await repo.read('site/content/index.mdx')).toContain('Not much about code.');
});

async function setupPull(change: Record<string, string>) {
  const { repo, task, head } = await setup();
  const pull = await openPull(repo, 'changes', change, `${head}~1`);
  // the project wants a ticket in each message
  await fs.writeFile('../.git/hooks/commit-msg', '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const { model, prompts } = script([edit('client.mdx', 'createClient', 'openClient'), 'A\n\nB']);
  const prepared = await prepare({ ...task, pull });
  const { files } = await run(prepared, { model });
  expect(files.map((file) => file.path)).toEqual(['site/content/client.mdx']);
  return { repo, pull, head, task: prepared, prompt: prompts[0] };
}

test('continues a pull request', async () => {
  workspaceBuild('echo "export {};" >> built.ts');
  const { repo, pull, head, prompt } = await setupPull({
    'site/content/index.mdx': page('Home', 'From a reviewer.'),
    'site/factory.config.ts': `import './built';\n${config('')}`,
  });
  expect(await repo.read('site/built.ts')).toBe('export {};\n');
  expect(await repo.read('site/content/index.mdx')).toContain('From a reviewer.');
  expect(await repo.git('log', '-1', '--format=%P')).toBe(`${pull.head} ${head}\n`);
  expect(prompt).toContain(`\`git diff ${head}...${pull.head}\` shows its edits`);
});

test('rebuilds a different base after installation, but not the host checkout', async () => {
  const { repo, task } = await setup();
  await repo.write({
    'package-lock.json': '{}',
  });
  await writeNpm(repo, 'echo "$*" >> log');
  const base = await repo.commit('add lockfile');
  await repo.write({ 'site/package.json': '{ "type": "module", "private": true }\n' });
  await repo.commit('make site private');
  workspaceBuild('echo built >> ../log');
  const { model } = script(['Nothing to do.', 'Nothing to do.']);
  await run(await prepare(task), { model });
  await run(await prepare({ ...task, base }), { model });
  expect(await repo.read('log')).toBe('ci\nbuilt\n');
});

test('starts over from the base when the pull request conflicts', async () => {
  const { repo, head, task, prompt } = await setupPull({
    'src/client.ts': 'export const other = 1;\n',
  });
  expect(await repo.git('rev-parse', 'HEAD')).toBe(`${head}\n`);
  expect(task.pull).toBeUndefined();
  expect(prompt).not.toContain('Your pull request');
});

test('a fork gets suggestions about its files, from an agent that reads the base', async () => {
  const { repo, task, head } = await setup();
  await repo.git('checkout', '-q', '-b', 'fork');
  await repo.write({ 'src/client.ts': 'export function openClient(retries = 3) {}\n' });
  const to = await repo.commit('feat: retries');
  await repo.git('update-ref', 'refs/pull/3/head', to);
  await repo.git('remote', 'add', 'origin', repo.git.root);
  await repo.git('checkout', '-q', 'main');
  const prepared = await prepare({ ...task, id: 'pr-3', fork: 3, range: { from: head, to } });
  expect(prepared).toMatchObject({ files: [], base: head });
  const { model, prompts, instructions } = script([
    bash(`git show ${to}:src/client.ts && cat site/content/client.mdx`),
    'In client.mdx, add: `retries` is 3 by default.',
  ]);
  const { files, summary } = await run(prepared, { model });
  expect(instructions()).toContain(`\`git show ${to}:<path>\``);
  expect(prompts[1]).toContain('retries = 3');
  expect(prompts[1]).toContain('createClient()');
  expect(files).toEqual([]);
  expect(summary).toContain('`retries` is 3');
});

test('keeps a direct comment on its pull request when code conflicts', async () => {
  const { repo, head } = await setup();
  const pull = await openPull(
    repo,
    'changes',
    { 'src/client.ts': 'export const other = 1;\n' },
    `${head}~1`,
  );
  const prepared = await prepare({
    id: 'pr-3',
    title: 'Fix docs',
    request: '@fumadocs polish client.mdx',
    pull,
    thread: 'https://github.com/acme/docs/pull/3',
  });
  expect(prepared.pull).toEqual({ ...pull, own: false });
  expect(prepared.request).toContain('src/client.ts');
});

test('resolves merge conflicts in docs files on its pull request', async () => {
  const { repo, head } = await setup(
    `checks: ['echo rewritten > content/server.mdx; test -f ../again || { touch ../again; exit 1; }']`,
  );
  await repo.write({
    'site/content/server.mdx': page(
      'Server',
      'Line 1.\n\nLine 2.\n\nLine 3.\n\nLine 4.\n\nLine 5.',
    ),
  });
  const base0 = await repo.commit('docs: baseline server');

  const pull = await openPull(
    repo,
    'changes',
    {
      'site/content/client.mdx': page('Client PR', 'From PR: call `openClient()`.'),
      'site/content/index.mdx': page('Home', 'From a human commit on the PR.'),
      'site/content/server.mdx': page(
        'Server',
        'PR Line 1.\n\nLine 2.\n\nLine 3.\n\nLine 4.\n\nLine 5.',
      ),
    },
    base0,
  );
  await repo.write({
    'src/client.ts': 'export function openClient(retries = 3) {}\n',
    'site/content/client.mdx': page('Client Main', 'From main: call `openClient()`.'),
    'site/content/server.mdx': page(
      'Server',
      'Line 1.\n\nLine 2.\n\nLine 3.\n\nLine 4.\n\nMain Line 5.',
    ),
  });
  const latest = await repo.commit('feat: add retries and edit docs');

  const prepared = await prepare({
    id: 'changes',
    title: 'Update the docs',
    range: { from: head, to: latest },
    pull,
  });
  expect(prepared.pull).toEqual({ ...pull, conflicts: ['site/content/client.mdx'] });

  const { model, prompts } = script([
    bash('git merge --abort'),
    'Gave up\n\nThe merge is gone.',
    // with `theirs` in the markers instead of the commit, and longer ones
    bash(
      `git merge -q ${latest} || true; echo '*.mdx conflict-marker-size=10' > "$(git rev-parse --git-path info/attributes)"; git checkout --conflict=merge -- ':/site/content/client.mdx'`,
    ),
    'Forgot markers\n\nStill conflicted.',
    {
      tool: 'write',
      input: {
        file_path: 'site/content/client.mdx',
        content: page('Client', 'Resolved: call `openClient(retries)` (defaults to 3).'),
      },
    },
    'Resolve conflicts and document retries\n\nMerged both sides and documented `retries`.',
    'Resolve conflicts and document retries\n\nMerged both sides and documented `retries`.',
  ]);
  const result = await run(prepared, { model });
  expect(prompts[0]).toContain('## Merge conflicts');
  expect(prompts[0]).toContain('- site/content/client.mdx');
  // without the merge, the edits of the base would look like the ones of the agent
  expect(prompts[2]).toContain(`git merge ${latest}`);
  expect(prompts[4]).toContain('Resolve the conflicts in these files');
  expect(await repo.read('site/content/server.mdx')).toBe('rewritten\n');
  // all that the pull request changes, without what the check wrote
  expect(result.files.map(({ path, content }) => [path, decode(content)])).toEqual([
    ['site/content/index.mdx', page('Home', 'From a human commit on the PR.')],
    [
      'site/content/server.mdx',
      page('Server', 'PR Line 1.\n\nLine 2.\n\nLine 3.\n\nLine 4.\n\nMain Line 5.'),
    ],
    [
      'site/content/client.mdx',
      page('Client', 'Resolved: call `openClient(retries)` (defaults to 3).'),
    ],
  ]);
  expect(await repo.read('site/content/index.mdx')).toContain('From a human commit on the PR.');

  await repo.git('checkout', '-qf', 'main');
  const { model: stopped } = script([{ stream: [finish('stop', 10, '0')] }]);
  await expect(run(prepared, { model: stopped })).rejects.toThrow(
    'merge conflicts were not resolved in: site/content/client.mdx',
  );
});

test('says when resolved conflicts leave nothing of the pull request', async () => {
  const { repo, head } = await setup();
  const file = 'site/content/client.mdx';
  const pull = await openPull(repo, 'changes', {
    [file]: page('Client', 'From the pull request.'),
  });
  await repo.write({
    'src/client.ts': 'export function openClient(retries = 3) {}\n',
    [file]: page('Client', 'From main.'),
  });
  const to = await repo.commit('docs: edit the same page');
  const task = await prepare({
    id: 'changes',
    title: 'Update the docs',
    range: { from: head, to },
    pull,
  });
  const { model } = script([
    bash(`git checkout --theirs -- ':/${file}' && git add ':/${file}'`),
    'Keep main\n\nThe page on main is right.',
  ]);
  const result = await run(task, { model });
  expect(result.files).toEqual([]);
  expect(result.summary).toBe(
    'The page on main is right.\n\nWith its conflicts resolved, nothing is left of this pull request. You can close it.',
  );
});

test('catches delete/modify conflicts without markers and preserves auto-merged renames', async () => {
  const { repo, head } = await setup(
    `checks: ['echo generated | tee content/old.mdx > content/keep.mdx']`,
  );
  await repo.write({
    'site/content/old.mdx': page('Old', 'Line 1.\n\nLine 2.\n\nLine 3.\n\nLine 4.\n\nLine 5.'),
    'site/content/gone.mdx': page('Gone', 'Original.'),
    'site/content/keep.mdx': page('Keep', 'Original.'),
  });
  const base0 = await repo.commit('docs: baseline');

  const pull = await openPull(
    repo,
    'changes',
    {
      'site/content/old.mdx': page('Old', 'PR Line 1.\n\nLine 2.\n\nLine 3.\n\nLine 4.\n\nLine 5.'),
      'site/content/gone.mdx': page('Gone', 'Edited on PR.'),
      'site/content/keep.mdx': page('Keep', 'Edited on PR.'),
    },
    base0,
  );
  await repo.git('mv', 'site/content/old.mdx', 'site/content/new.mdx');
  await repo.write({
    'site/content/new.mdx': page('Old', 'Line 1.\n\nLine 2.\n\nLine 3.\n\nLine 4.\n\nMain Line 5.'),
  });
  await repo.git('rm', '-q', 'site/content/gone.mdx', 'site/content/keep.mdx');
  const latest = await repo.commit('docs: rename old and remove gone');

  const task = {
    id: 'changes',
    title: 'Update the docs',
    range: { from: head, to: latest },
    pull,
  };
  expect(await prepareTask(task)).toBeUndefined();
  await repo.write({ 'src/client.ts': 'export const client = true;\n' });
  task.range.to = await repo.commit('feat: update client');
  const prepared = await prepare(task);
  expect(prepared.pull?.conflicts).toEqual(['site/content/gone.mdx', 'site/content/keep.mdx']);

  const { model, prompts } = script([
    'Ignored conflict\n\nDid not touch gone.mdx.',
    bash('rm site/content/gone.mdx && git add site/content/keep.mdx'),
    edit('new.mdx', 'Line 3.', 'Agent Line 3.'),
    'Drop removed page\n\nRemoved `gone.mdx` to match main.',
  ]);
  const result = await run(prepared, { model });
  expect(prompts[1]).toContain('site/content/gone.mdx');
  expect(prompts[1]).toContain('site/content/keep.mdx');
  // the base has no `gone.mdx` and `old.mdx` already
  expect(result.files.map(({ path, content }) => [path, content && decode(content)])).toEqual([
    ['site/content/keep.mdx', page('Keep', 'Edited on PR.')],
    [
      'site/content/new.mdx',
      page('Old', 'PR Line 1.\n\nLine 2.\n\nAgent Line 3.\n\nLine 4.\n\nMain Line 5.'),
    ],
  ]);
});

test('a scheduled upgrade resolves manifests before installing, building and checking', async () => {
  const { repo } = await setup(
    `checks: ['echo check >> ../log; test -f fixed'], jobs: { upgrade: { task() {} } }`,
  );
  const pull = await openPull(repo, 'upgrade', {
    'site/package.json': '{ "type": "module", "name": "pull" }\n',
  });
  await repo.write({
    'site/package.json': '{ "type": "module", "name": "base" }\n',
    'package-lock.json': '{}',
  });
  await writeNpm(repo, 'grep -q resolved site/package.json || exit 1\necho "$*" >> log');
  await repo.commit('rename the site');
  workspaceBuild('echo build >> ../log');
  const task = await prepare({ ...jobsTask([{ name: 'upgrade' }]), pull });
  expect(task.pull?.conflicts).toEqual(['site/package.json']);
  const { model, prompts } = script([
    'Nothing to do.',
    {
      tool: 'write',
      input: {
        file_path: 'site/package.json',
        content: '{ "type": "module", "name": "resolved" }\n',
      },
    },
    'Resolve the conflict\n\nKept the new name.',
    bash('touch site/fixed'),
    'Resolve the conflict\n\nKept the new name.',
  ]);
  const result = await run(task, { model });
  expect(prompts[0]).toContain('Nothing else is left to do, only resolve the conflicts.');
  expect(prompts[1]).toContain('Resolve the conflicts in these files');
  expect(result.files.map(({ path }) => path)).toEqual(['site/fixed', 'site/package.json']);
  expect(await repo.read('log')).toBe('ci\nbuild\ncheck\ncheck\n');
});

test('conflicts anywhere wait for the agent before an installation reads them', async () => {
  const { repo, head } = await setup();
  await repo.write({
    'package-lock.json': '{}',
    'site/source.config.ts': 'export const a = 1;\n',
  });
  // like the `postinstall` of Fumadocs MDX
  await writeNpm(repo, '! grep -q "<<<" site/source.config.ts && echo "$*" >> log');
  const pull = await openPull(
    repo,
    'upgrade',
    {
      'site/package.json': '{ "type": "module", "private": true }\n',
      'site/source.config.ts': 'export const a = 2;\n',
    },
    await repo.commit('add lockfile'),
  );
  await repo.write({ 'site/source.config.ts': 'export const a = 3;\n' });
  const latest = await repo.commit('change the config');
  workspaceBuild('echo build >> ../log');

  // a comment, for a site that turned the weekly upgrades off
  await repo.write({ 'site/factory.config.ts': config('jobs: { upgrade: false }') });
  const prepared = await prepare({
    id: 'pr-3',
    title: 'Upgrade Fumadocs',
    kind: 'upgrade',
    request: '@fumadocs resolve the conflicts',
    range: { from: head, to: latest },
    pull,
  });
  await repo.git('checkout', '-q', '.');
  const { model } = script([
    bash('echo "export const a = 4;" > site/source.config.ts'),
    'Resolve the conflict\n\nKept both.',
  ]);
  const { files, checks } = await run(prepared, { model });
  expect(checks).toEqual([{ name: check }]);
  expect(await repo.read('log')).toBe('ci\nbuild\n');
  expect(files.map(({ path }) => path)).toEqual(['site/package.json', 'site/source.config.ts']);
});

test('a manifest conflict feeds deferred install failures back to the agent, and reports one that stays', async () => {
  const { repo } = await setup('jobs: { upgrade: { task() {} } }');
  const pull = await openPull(repo, 'upgrade', {
    'site/package.json': '{ "type": "module", "name": "pull" }\n',
  });
  await repo.write({
    'site/package.json': '{ "type": "module", "name": "base" }\n',
    'package-lock.json': '{"old":true}\n',
  });
  await writeNpm(
    repo,
    'grep -q synced package-lock.json || { echo "lockfile out of sync" >&2; exit 1; }',
  );
  await repo.commit('rename the site');
  const task = await prepare({ id: 'upgrade', title: 'Upgrade Fumadocs', kind: 'upgrade', pull });

  const resolvePkg = {
    tool: 'write',
    input: {
      file_path: 'site/package.json',
      content: '{ "type": "module", "name": "resolved" }\n',
    },
  };
  const { model, prompts } = script([
    resolvePkg,
    'Resolve package.json\n\nUpdated manifest.',
    { tool: 'write', input: { file_path: 'package-lock.json', content: '{"synced":true}\n' } },
    'Sync lockfile\n\nUpdated package-lock.json.',
  ]);
  const result = await run(task, { model });
  expect(prompts[2]).toContain('lockfile out of sync');
  expect(result.files.map(({ path }) => path)).toEqual(['package-lock.json', 'site/package.json']);

  await repo.git('checkout', '-qf', 'main');
  const { model: broken } = script([
    resolvePkg,
    'Round 0\n\nResolved.',
    'Round 1\n\nStill broken.',
    'Round 2\n\nStill broken.',
  ]);
  expect((await run(task, { model: broken })).checks).toEqual([
    { name: 'install', output: expect.stringContaining('lockfile out of sync') },
  ]);
});

test('keeps a resolved merge when the time of the run ends its installation', async () => {
  const { repo } = await setup();
  const pull = await openPull(repo, 'upgrade', {
    'site/package.json': '{ "type": "module", "name": "pull" }\n',
  });
  await repo.write({
    'site/package.json': '{ "type": "module", "name": "base" }\n',
    'package-lock.json': '{}',
  });
  await writeNpm(repo, 'echo "{ half" > site/package.json; sleep 60');
  await repo.commit('rename the site');
  const task = await prepare({
    id: 'pr-3',
    title: 'Upgrade Fumadocs',
    kind: 'upgrade',
    request: '@fumadocs resolve the conflicts',
    pull,
  });
  const resolved = '{ "type": "module", "name": "resolved" }\n';
  const { model } = script([
    {
      tool: 'write',
      input: {
        file_path: 'site/package.json',
        content: resolved,
      },
    },
    'Resolve the conflict\n\nKept the new name.',
  ]);
  const limits = { ...task.limits, minutes: 0.1 };
  expect(await run({ ...task, limits }, { model })).toMatchObject({
    incomplete: true,
    title: 'Resolve the conflict',
    files: [{ path: 'site/package.json', content: Buffer.from(resolved).toString('base64') }],
    checks: [{ name: 'install', output: expect.stringContaining('the time of the run was up') }],
  });
});

test('a job that the config removed does not run on its conflicted pull request', async () => {
  const { repo } = await setup('jobs: { upgrade: false }');
  const pull = await openPull(repo, 'upgrade', {
    'site/package.json': '{ "type": "module", "name": "pull" }\n',
  });
  await repo.write({ 'site/package.json': '{ "type": "module", "name": "base" }\n' });
  await repo.commit('rename the site');
  const task = await prepare({ id: 'upgrade', title: 'Upgrade Fumadocs', kind: 'upgrade', pull });
  expect(task.pull?.conflicts).toEqual(['site/package.json']);
  const { model, prompts } = script(['never asked']);
  const result = await run(task, { model });
  expect(prompts).toEqual([]);
  expect(result.files).toEqual([]);
  expect(result.summary).toBe('`factory.config.ts` has no job `upgrade`.');
});

test('a comment on an upgrade pull request keeps its request and can edit manifests', async () => {
  const { repo } = await setup();
  const prepared = await prepare({
    id: 'pr-4',
    title: 'Upgrade Fumadocs',
    kind: 'upgrade',
    request: '@fumadocs keep react at 19',
  });
  const { model, prompts } = script([
    {
      tool: 'write',
      input: { file_path: 'site/package.json', content: '{ "type": "module", "private": true }\n' },
    },
    'Keep react 19\n\nUpdated `site/package.json`.',
  ]);
  const result = await run(prepared, { model });
  expect(prompts[0]).toContain('@fumadocs keep react at 19');
  expect(result.files.map(({ path }) => path)).toEqual(['site/package.json']);
  expect(await repo.read('site/package.json')).toContain('"private": true');
});

test('merges the base into a pull request that is checked out already', async () => {
  const { repo, task, head } = await setup();
  const branch = 'docs-factory/changes.1';
  await repo.git('checkout', '-q', '-b', branch, `${head}~1`);
  await repo.write({ 'site/content/index.mdx': page('Home', 'From a reviewer.') });
  const pull = { number: 3, branch, head: await repo.commit('docs: earlier run'), own: true };
  const { model } = script(['Nothing to do.']);
  await run(await prepare({ ...task, base: head, pull }), { model });
  expect(await repo.git('log', '-1', '--format=%P')).toBe(`${pull.head} ${head}\n`);
  expect(await repo.git('rev-parse', branch)).toBe(`${pull.head}\n`);
});

test('keeps the edits when the model fails after them', async () => {
  const { task } = await setup();
  const { model } = script([edit('client.mdx', 'createClient', 'openClient')]);
  const result = await run(await prepare(task), { model });
  expect(result).toMatchObject({
    incomplete: true,
    title: 'Update the docs',
    summary: expect.stringContaining('The model failed: no answer'),
    checks: [],
  });
  expect(result.files).toHaveLength(1);

  const other = await setup();
  await expect(run(await prepare(other.task), { model: script([]).model })).rejects.toThrow(
    'no answer',
  );
});

const terminated = cut({ type: 'error', error: new Error('terminated') });

test.each<[string, Answer]>([
  ['with an error', terminated],
  ['without its end', cut()],
  ['before a tool runs', cut(call('1', 'bash', { command: 'rm site/content/*' }))],
  ['with a bad end', cut(finish('error', 10, '0'))],
])(
  'an answer that breaks off %s is asked for again, with the steps before it',
  async (_, broken) => {
    const { task } = await setup("checks: ['grep -q openClient content/server.mdx']");
    const { model, prompts } = script([
      broken,
      edit('client.mdx', 'createClient', 'openClient'),
      broken,
      'A\n\nB',
      // the first one after a check failed
      broken,
      edit('server.mdx', 'createClient', 'openClient'),
      'Title:\nA\n\nB',
    ]);
    const result = await run(await prepare(task), { model });
    expect(result).toMatchObject({ incomplete: false, title: 'A', files: [{}, {}] });
    for (const i of [0, 2, 4]) expect(prompts[i + 1]).toBe(prompts[i]);
  },
);

// the gateway can report an error as text, or as an object without a message
test.each<[string, Answer]>([
  ['terminated', terminated],
  ['"Upstream failed"', cut({ type: 'error', error: 'Upstream failed' })],
  ['{"name":"AI_Error"}', cut({ type: 'error', error: { name: 'AI_Error' } })],
  ['the answer broke off', cut()],
])('an answer that breaks off twice ends the run: %s', async (reason, broken) => {
  const { task } = await setup();
  const { model, prompts } = script([
    edit('client.mdx', 'createClient', 'openClient'),
    broken,
    broken,
    'never asked',
  ]);
  expect(await run(await prepare(task), { model })).toMatchObject({
    incomplete: true,
    summary: `The model failed: ${reason}`,
    files: [{}],
  });
  expect(prompts).toHaveLength(3);
});

test('an empty answer is not the end of the work', async () => {
  const { task } = await setup();
  const { model } = script([{ stream: [finish('stop', 10, '0')] }]);
  await expect(run(await prepare(task), { model })).rejects.toThrow(
    'The model ended without an answer.',
  );
});

test('an answer that fails at its end is counted', async () => {
  const { task } = await setup();
  const { model } = script([cut(finish('error', 10, '0')), 'Nothing to do.']);
  expect(await run(await prepare(task), { model })).toMatchObject({
    tokens: { input: 20, cached: 4, output: 10 },
  });
});

test('what Git cannot add does not end the run, and links are no part of the result', async () => {
  const { task } = await setup();
  const { model, prompts } = script([
    bash('mkdir try && git init -q try && echo a > try/a'),
    bash('cd site/content && mv client.mdx real.mdx && ln -s real.mdx client.mdx'),
    'A\n\nB',
    'A\n\nB',
  ]);
  const { files, leftOut } = await run(await prepare(task), { model });
  expect(prompts[3]).toContain("the task can't change them:\n\n- site/content/client.mdx\n");
  expect(files.map((file) => file.path)).toEqual(['site/content/real.mdx']);
  expect(leftOut).toEqual(['site/content/client.mdx']);
});

// each provider refuses a history that lost something else
test.each(['anthropic/claude-opus-5.5', 'moonshotai/kimi-k3', 'openai/gpt-6'])(
  'a conversation that outgrows the context window of %s',
  async (modelId) => {
    const { repo, task } = await setup();
    await repo.write({ 'big.txt': 'word '.repeat(5_000) });
    const signed = new Map<string, string>();
    const sizes: number[] = [];
    let notes = 0;
    const tokens = (prompt: Prompt) => Math.ceil(JSON.stringify(prompt).length / 4);
    const model = createModel({
      modelId,
      tokens,
      answer(prompt) {
        const total = tokens(prompt);
        if (total > 200_000) throw new Error('prompt is too long');
        expect(JSON.stringify(prompt[1])).toContain('+export function openClient');
        if (prompt.length > 2 && prompt.at(-1)!.role === 'user')
          return [{ type: 'text', text: `notes ${++notes}` }];
        if (notes > 0) expect(JSON.stringify(prompt[2])).toContain(`notes ${notes}`);
        sizes.push(total);
        for (const [i, { role, content }] of prompt.entries()) {
          if (role !== 'assistant') continue;
          const reasoning = content.find((part) => part.type === 'reasoning');
          if (!reasoning && modelId.includes('kimi')) throw new Error('reasoning is missing');
          if (
            reasoning &&
            modelId.includes('claude') &&
            signed.get(reasoning.text) !== JSON.stringify(prompt.slice(0, i))
          )
            throw new Error('reasoning of a different conversation');
        }
        const step = sizes.length;
        signed.set(`step ${step}`, JSON.stringify(prompt));
        if (step === 8) return [{ type: 'text', text: 'Nothing to do.' }];
        const parts: Part[] = [{ type: 'reasoning', text: `step ${step}` }];
        for (let i = 0; i < 10; i++)
          parts.push(call(`${step}-${i}`, 'bash', { command: 'cat big.txt' }));
        return parts;
      },
    });
    const result = await run(await prepare(task), { model });
    expect(result).toMatchObject({ summary: 'Nothing to do.', incomplete: false });
    expect(sizes).toHaveLength(8);
    expect(notes).toBeGreaterThan(1);
    expect(Math.max(...sizes)).toBeLessThan(200_000);
  },
);

test('the size of the last results counts for the context, without images', async () => {
  const { repo, task } = await setup();
  await repo.write({
    'big.txt': '字'.repeat(25_000),
    'site/factory.config.ts': `import { tool, jsonSchema } from 'ai';
${config(`tools: () => ({ screenshot: tool({
  inputSchema: jsonSchema({ type: 'object' }),
  execute: () => 'x',
  toModelOutput: () => ({ type: 'content', value: [
    { type: 'file', mediaType: 'image/png', data: { type: 'data', data: 'a'.repeat(300_000) } },
  ] }),
}) })`)}`,
  });
  const notes: number[] = [];
  const answers = [
    [call('1', 'screenshot', {})],
    [call('2', 'screenshot', {})],
    [call('3', 'bash', { command: 'cat big.txt' }), call('4', 'bash', { command: 'cat big.txt' })],
  ];
  const model = createModel({
    tokens: () => 140_000,
    answer(prompt) {
      if (prompt.length > 2 && prompt.at(-1)!.role === 'user') {
        notes.push(answers.length);
        return [{ type: 'text', text: 'notes' }];
      }
      return answers.shift() ?? [{ type: 'text', text: 'Nothing to do.' }];
    },
  });
  await run(await prepare(task), { model });
  // once, after the two long texts
  expect(notes).toEqual([0]);
});

test('a model that calls a tool instead of writing notes', async () => {
  const { repo, task } = await setup();
  const step = (id: string): Part[] => [
    call(id, 'bash', { command: 'mkdir -p bin; echo a >> bin/ran' }),
  ];
  const requests: string[] = [];
  const model = createModel({
    tokens: () => 180_000,
    answer(prompt) {
      const last = prompt.at(-1)!;
      requests.push(JSON.stringify(prompt));
      if (requests.length < 3) return step(String(requests.length));
      if (last.role === 'tool') return [{ type: 'text', text: 'Nothing to do.' }];
      return requests.length === 3
        ? [{ type: 'text', text: 'Let me look.' }, ...step('3')]
        : [{ type: 'text', text: 'the notes' }];
    },
  });
  await run(await prepare(task), { model });
  expect(requests).toHaveLength(5);
  expect(requests[4]).toContain('the notes');
  expect(requests[4]).not.toContain('Let me look');
  // only the two steps ran
  expect(await repo.read('bin/ran')).toBe('a\na\n');
  expect(model.doStreamCalls.map(({ toolChoice }) => toolChoice?.type)).toEqual([
    'auto',
    'auto',
    'auto',
    'none',
    'auto',
  ]);
});

test('notes count for the limits', async () => {
  const { task } = await setup('limits: { steps: 3 }');
  let requests = 0;
  const model = createModel({
    tokens: () => 180_000,
    answer: () => [call(String(++requests), 'bash', { command: 'true' })],
  });
  await expect(run(await prepare(task), { model })).rejects.toThrow(/limits\.steps/);
  // two steps, and notes that called a tool
  expect(requests).toBe(3);
});

test('notes for a service that calls the model itself', () => {
  expect(notesFor([], 200_000)).toBeUndefined();
  const image = { type: 'image', image: 'a'.repeat(300_000) } as const;
  expect(notesFor([{ role: 'user', content: [image] }], 0)).toBeUndefined();
  const system: ModelMessage = { role: 'system', content: 'the task' };
  const notes = notesFor(
    [
      system,
      { role: 'user', content: 'a' },
      { role: 'assistant', content: 'b' },
      { role: 'user', content: 'c' },
    ],
    160_000,
  )!;
  expect(notes.request[0]).toBe(system);
  expect(notes.compact('notes', 'openai/gpt-6')[0]).toEqual(system);
});

test('the code can be in other repositories', async () => {
  const { repo } = await setup("ignore: ['**/*.test.ts']");
  const { dir, before, after } = await createCode(repo.git.root, {
    // `include` is about the repository of the docs
    'site/content/client.ts': 'export function openClient() {}\n',
    'client.test.ts': 'test();\n',
    'big.ts': 'big();\n'.repeat(20_000),
    'middle.ts': 'middle();\n'.repeat(3500),
  });
  const sdk = { repository: 'acme/sdk', dir, range: { from: before, to: after } };
  const cli = { repository: 'acme/cli', dir: '/code/acme/cli' };
  const asked: Task = { id: 'changes', title: 'Update the docs', code: [sdk, cli] };
  const { model, prompts, instructions } = script([
    edit('client.mdx', 'createClient', 'openClient'),
    'A\n\nB',
  ]);
  const { files } = await run(await prepare(asked), { model });
  expect(prompts[0]).toContain('## Commits of acme/sdk\n');
  expect(prompts[0]).toContain('+export function openClient');
  expect(prompts[0]).toContain(
    `\`git -C ${dir} diff ${before} ${after} -- <file>\`:\n\n- big.ts\n`,
  );
  expect(instructions()).toContain(`- acme/sdk: \`${dir}\`\n- acme/cli: \`/code/acme/cli\`\n`);
  expect(prompts[0]).not.toContain('client.test');
  expect(files.map((file) => file.path)).toEqual(['site/content/client.mdx']);

  // all of them share the room of a message
  const all = [1, 2, 3].map((i) => ({ ...sdk, repository: `acme/${i}` }));
  const one = (await prepare({ ...asked, code: [sdk] }))!.change!;
  expect((await prepare({ ...asked, code: all }))!.change!.length).toBeLessThan(one.length * 2);

  // nothing is new in any of them
  const same = { ...sdk, range: { from: after, to: after } };
  expect(await prepare({ ...asked, code: [same, cli] })).toBeUndefined();
  for (const dir of [undefined, '/nope'])
    await expect(prepare({ ...asked, code: [{ ...sdk, dir }] })).rejects.toThrow(
      dir ?? 'the commits are of `acme/sdk`',
    );
});

test('docs sites, like those of Fumadocs, zod, nuqs and prisma/web', () => {
  const sites: string[] = [];
  for (const file of [
    'apps/docs/factory.config.ts',
    'examples/next/factory.config.ts',
    'packages/create-app/template/+next+fuma-docs-mdx/factory.config.ts',
    'packages/factory/test/fixtures/site/factory.config.mts',
    'packages/docs/factory.config.ts',
    'packages/docs/factory.vite.ts',
    'apps/blog/factory.config.js',
    'apps/blog/my-factory.config.ts',
    'factory.config.mjs',
  ])
    if (isSiteConfig(file)) sites.push(file);
  expect(sites).toEqual([
    'apps/docs/factory.config.ts',
    'packages/docs/factory.config.ts',
    'apps/blog/factory.config.js',
    'factory.config.mjs',
  ]);

  const prisma = ['apps/blog', 'apps/docs', 'apps/eclipse', 'apps/handbook', 'apps/site'];
  expect(otherSites('apps/docs', prisma)).toEqual([
    'apps/blog',
    'apps/eclipse',
    'apps/handbook',
    'apps/site',
  ]);
  expect(otherSites('apps/doc', ['apps/docs', 'apps/doc'])).toEqual(['apps/docs']);
  // the root and folders around a site hold its own files
  expect(otherSites('', ['', 'apps/blog'])).toEqual(['apps/blog']);
  expect(otherSites('apps/v1/apps/www', ['', 'apps/v1', 'apps/v1/apps/www', 'apps/v2'])).toEqual([
    'apps/v2',
  ]);
  expect(otherSites('apps/v1', ['apps/v1', 'apps/v1/apps/www'])).toEqual(['apps/v1/apps/www']);

  expect(prefixOf('changes', '')).toBe('docs-factory/changes.');
  expect(prefixOf('issue-12', 'apps/docs')).toBe('docs-factory/apps/docs/issue-12.');
  // no site starts like the root
  expect(prefixOf('changes', 'changes.v2/www')).toBe('docs-factory/changes-v2/www/changes.');
  expect(prefixOf('changes', 'apps/my docs~')).toBe('docs-factory/apps/my-docs-/changes.');
  for (const [branch, site, expected] of [
    ['docs-factory/apps/docs/changes.x', 'apps/docs', true],
    ['docs-factory/apps/docs/changes.x', '', false],
    ['docs-factory/apps/docs/changes.x', 'apps', false],
    ['docs-factory/apps/docs/v1/changes.x', 'apps/docs', false],
    // of the docs site at the root, or of the only one in the repository
    ['docs-factory/changes.x', '', true],
    ['docs-factory/changes.x', 'apps/docs', false],
    ['feature/docs', '', false],
  ] as const)
    expect([branch, site, isBranchOf(branch, site)]).toEqual([branch, site, expected]);
});

test('the files of other docs sites are no code of a site, like in prisma/web', async () => {
  const { repo, task } = await setup();
  const config = "export default { source: [], include: ['apps/blog/content/**'] };\n";
  await repo.write({
    'apps/blog/factory.config.ts': config,
    'apps/blog/src/lib/source.tsx': 'export const blog = loader({});\n',
    'site/v1/factory.config.ts': config,
    'site/v1/api.ts': 'export function v1() {}\n',
    'examples/next/factory.config.ts': config,
    'packages/ui/button.tsx': 'export function Button() {}\n',
  });
  const from = await repo.commit('feat: add the blog');
  await repo.write({
    'apps/blog/src/lib/source.tsx': 'export const posts = loader({});\n',
    'site/v1/api.ts': 'export function legacy() {}\n',
  });
  await repo.commit('feat(blog): rename the loader');
  expect(await prepareTask({ ...task, range: { from, to: 'HEAD' } })).toBeUndefined();

  // the config of an example makes no docs site
  await repo.write({
    'packages/ui/button.tsx': 'export function UIButton() {}\n',
    'examples/next/page.tsx': 'export default function Page() {}\n',
  });
  await repo.commit('feat(ui): rename Button');
  const { change, files, branch } = await prepare({ ...task, range: { from, to: 'HEAD' } });
  expect(change).toContain('+export function UIButton() {}');
  expect(change).toContain('+export default function Page() {}');
  expect(change).not.toMatch(/apps\/blog|site\/v1/);
  expect(files).toEqual(['site/content/**', '!apps/blog', '!site/v1', ...hosts]);
  expect(branch).toMatch(/^docs-factory\/site\/changes\.\w+$/);

  const upgrade = await prepare({ id: 'upgrade', title: 'Upgrade', kind: 'upgrade' });
  expect(upgrade.files).toEqual([
    'site/content/**',
    'site/**',
    '!apps/blog',
    '!site/v1',
    ...manifests,
    ...hosts,
  ]);
});

test('a request sees the edits of the docs', async () => {
  const { repo, task } = await setup();
  await repo.write({ 'site/content/index.mdx': page('Home', 'A new paragraph.') });
  const to = await repo.commit('docs: add a paragraph');
  const { model, prompts } = script(['Nothing to do.']);
  const range = { from: task.range!.from, to };
  await run(await prepare({ ...task, request: 'Undo it', range }), { model });
  expect(prompts[0]).toContain('+A new paragraph.');
});

test('each guide is in the prompt once', async () => {
  const { repo, task } = await setup();
  await repo.write({
    'CLAUDE.md': 'Use short sentences.\n',
    'site/CLAUDE.md': 'Rules of the site.\n',
    'site/content/AGENTS.md': 'Writing docs.\n',
    'src/AGENTS.md': 'Only code.\n',
  });
  const { model } = script(['Nothing to do.']);
  await run(await prepare(task), { model });
  const prompt = JSON.stringify(model.doStreamCalls[0].prompt);
  expect(prompt.split('Use short sentences.')).toHaveLength(2);
  expect(prompt).toContain('# site/CLAUDE.md\\n\\nRules of the site.');
  expect(prompt).toContain('Writing docs.');
  expect(prompt).not.toContain('Only code.');

  // the most specific ones matter most
  await repo.write({ 'AGENTS.md': 'a'.repeat(70_000) });
  const { model: other } = script(['Nothing to do.']);
  await run(await prepare(task), { model: other });
  expect(JSON.stringify(other.doStreamCalls[0].prompt)).toContain('Writing docs.');
});

test('writes the conventions of the docs', async () => {
  const { repo } = await setup();
  // the CLI wrote it, and committed nothing
  await repo.write({ 'site/factory.config.ts': null });
  await repo.commit('chore: before the setup');
  await repo.write({ 'site/factory.config.ts': config(''), 'src/draft.ts': 'export {};\n' });
  const { model, prompts } = script([
    { tool: 'write', input: { file_path: 'site/AGENTS.md', content: '## Writing docs\n' } },
    'A\n\nB',
  ]);
  const task = await prepare({ id: 'setup', title: 'Set up', kind: 'init' });
  const { files, leftOut } = await run(task, { model });
  expect(prompts[0]).toContain('`## Writing docs` into `site/AGENTS.md`');
  expect(files.map((file) => file.path)).toEqual(['site/AGENTS.md', 'site/factory.config.ts']);
  // the draft is the work of the user
  expect(leftOut).toEqual([]);
});

test('a setup makes a site load that needs its own plugin', async () => {
  const { repo } = await setup();
  await repo.write({
    'site/source.ts': `${source("{ baseUrl: '/docs' }")}import 'virtual:nav';\n`,
  });
  await repo.commit('feat: add a plugin');
  const fix = `
import { fumadocsMdx } from 'fumadocs-mdx/vite';
const nav = { name: 'nav', resolveId: (id) => id === 'virtual:nav' ? '\\0nav' : undefined, load: (id) => id === '\\0nav' ? '' : undefined };
export default { plugins: [fumadocsMdx(), nav] };
`;
  const { model, prompts } = script([
    bash('cd site && npx --no @fumadocs/factory check'),
    { tool: 'write', input: { file_path: 'site/AGENTS.md', content: '## Writing docs\n' } },
    'A\n\nB',
    { tool: 'write', input: { file_path: 'site/factory.vite.ts', content: fix } },
    'A\n\nB',
  ]);
  await expect(prepare({ id: 'request', title: 'Edit', request: 'Edit' })).rejects.toThrow(
    'virtual:nav',
  );
  const task = await prepare({ id: 'setup', title: 'Set up', kind: 'init' });
  const { files, checks } = await run(task, { model });
  expect(prompts[1]).toContain('virtual:nav');
  expect(prompts[3]).toMatch(/check` fails:[^]*virtual:nav/);
  expect(files.map((file) => file.path)).toEqual(['site/AGENTS.md', 'site/factory.vite.ts']);
  expect(checks).toEqual([{ name: check }]);
});

test('a setup writes the config of docs without a framework that Factory knows', async () => {
  const { repo } = await setup();
  await repo.write({
    'site/package.json': null,
    'site/factory.config.ts': null,
    'site/factory.vite.ts': null,
  });
  await repo.commit('chore: no Node.js');
  const write = (include: string) => ({
    tool: 'write',
    input: {
      file_path: 'site/factory.config.ts',
      content: `export default { include: ['${include}'], checks: ['test -f content/index.mdx'] };\n`,
    },
  });
  const { model, prompts } = script([
    write('content'),
    'A\n\nB',
    write('site/content'),
    'A\n\nB',
    edit('client.mdx', 'createClient', 'openClient'),
    'A\n\nB',
  ]);
  const task = await prepare({ id: 'setup', title: 'Set up', kind: 'init' });
  const { files, checks } = await run(task, { model });
  expect(prompts[0]).not.toContain('Fumadocs `loader()`');
  expect(prompts[2]).toContain('`include` matches no file');
  expect(files.map((file) => file.path)).toEqual(['site/factory.config.ts']);
  expect(checks).toEqual([{ name: check }, { name: 'test -f content/index.mdx' }]);

  // then it works like any other site, without upgrades
  await repo.commit('docs: set up Factory');
  const asked = await prepare({ id: 'request', title: 'Edit', request: 'Edit' });
  expect((await run(asked, { model })).files.map((file) => file.path)).toEqual([
    'site/content/client.mdx',
  ]);
  expect(prompts[4]).not.toContain('getPages()');
  const upgrade = await prepare({ id: 'upgrade', title: 'Upgrade', kind: 'upgrade' });
  expect(await run(upgrade, { model })).toMatchObject({
    summary: '`factory.config.ts` has no job `upgrade`.',
    files: [],
  });
});

test('a config of a setup that never loads ends with the time of the run', async () => {
  await setup();
  const content = 'await new Promise(() => {});\nexport default { include: [] };\n';
  const { model } = script([
    { tool: 'write', input: { file_path: 'site/factory.config.ts', content } },
    'A\n\nB',
  ]);
  const task = await prepare({ id: 'setup', title: 'Set up', kind: 'init' });
  const limits = { ...task.limits, minutes: 0.05 };
  expect(await run({ ...task, limits }, { model })).toMatchObject({
    incomplete: true,
    checks: [{ name: check, output: 'The run reached `limits.minutes`.' }],
  });
});

test.each([
  [{ 'fumadocs-core': '17.0.0' }, 'the output of Fumadocs `loader()`'],
  [{ 'fumadocs-mdx': '16.0.0' }, 'the output of Fumadocs `loader()`'],
  [{ 'fumadocs-core': '17.0.0', fumapress: '2.2.1' }, 'pressSource(press)'],
  [{ vitepress: '2.0.0', '@fumadocs/factory': '1.0.0' }, 'Find the docs of this project'],
])('a setup with %j has the steps of its framework', async (dependencies, steps) => {
  const { repo } = await setup();
  await repo.write({ 'site/package.json': JSON.stringify({ type: 'module', dependencies }) });
  await repo.commit('chore: add packages');
  const { model, prompts } = script(['Nothing to do.']);
  await run(await prepare({ id: 'setup', title: 'Set up', kind: 'init' }), { model });
  expect(prompts[0]).toContain(steps);
});

/** a site as the CLI created it, in a repository without docs */
async function createSite() {
  const { repo } = await setup();
  const template: Record<string, string | null> = {
    'site/.gitignore': '!*\nnode_modules\nbuilt\n',
    'site/package.json': JSON.stringify({
      type: 'module',
      scripts: { build: 'touch built && ! grep -r broken content' },
      dependencies: { 'fumadocs-core': '17.0.0' },
    }),
  };
  for (const name of ['factory.config.ts', 'factory.vite.ts', 'source.ts'])
    template[`site/${name}`] = await repo.read(`site/${name}`);
  await repo.git('rm', '-rqf', 'site');
  await repo.commit('chore: no docs');
  await repo.write(template);
  process.chdir(`${repo.git.root}/site`);
  return repo;
}

const newPage = (name: string, text: string): Answer => ({
  tool: 'write',
  input: { file_path: `site/content/${name}.mdx`, content: page('Page', text) },
});

test('creates the pages of a new site', async () => {
  await createSite();
  const { model, prompts } = script([
    newPage('index', 'broken'),
    { tool: 'write', input: { file_path: 'src/client.ts', content: '' } },
    'A\n\nB',
    newPage('index', 'Fine.'),
    bash('git checkout -q src'),
    'A\n\nB',
  ]);
  const task = await prepare({
    id: 'setup',
    title: 'Create the docs site',
    kind: 'create',
    request: 'It is for sailors.',
  });
  const { files, checks, leftOut } = await run(task, { model });
  expect(prompts[0]).toContain('The owner says: It is for sailors.');
  expect(prompts[3]).toContain('Revert these files');
  expect(prompts[3]).toContain('`npm run build` fails');
  expect(files.map((file) => file.path)).toEqual([
    'site/.gitignore',
    'site/content/index.mdx',
    'site/factory.config.ts',
    'site/factory.vite.ts',
    'site/package.json',
    'site/source.ts',
  ]);
  expect(leftOut).toEqual([]);
  expect(checks).toEqual([{ name: check }, { name: 'npm run build' }]);
});

test('a new site with Fumapress has the guides of Fumapress only', async () => {
  const repo = await createSite();
  await repo.write({
    'site/package.json': JSON.stringify({
      type: 'module',
      scripts: { build: 'true' },
      dependencies: { 'fumadocs-core': '17.0.0', fumapress: '2.3.0' },
    }),
  });
  const { model, prompts } = script([newPage('index', 'Fine.'), 'A\n\nB']);
  await run(await prepare({ id: 'setup', title: 'Create the docs site', kind: 'create' }), {
    model,
  });
  expect(prompts[0]).toContain('npx fumapress agent plan');
  expect(prompts[0]).not.toContain('@fumadocs/cli');
});

test('goes on with a new site that an earlier run left in its pull request', async () => {
  const repo = await createSite();
  const pull = await openPull(repo, 'setup', {
    'site/package-lock.json': '{}\n',
    'site/content/index.mdx': page('Home'),
  });
  // only the pull request has the site
  await fs.mkdir(`${repo.git.root}/site`, { recursive: true });
  process.chdir(`${repo.git.root}/site`);
  await writeNpm(repo, '[ "$1" != ci ] || mkdir node_modules');
  const { model, prompts } = script(['Nothing to do.', newPage('guide', 'Fine.'), 'A\n\nB']);
  const task = { id: 'setup', title: 'Create the docs site', kind: 'create' as const, pull };
  const prepared = await prepare(task);
  expect(prepared.pull).toEqual(pull);
  expect((await run(prepared, { model })).files).toEqual([]);
  expect(prompts[0]).toContain('You opened #3 in an earlier run');
  const { files, checks } = await run(await prepare(task), { model });
  expect(files.map((file) => file.path)).toEqual(['site/content/guide.mdx']);
  expect(checks).toEqual([{ name: check }, { name: 'npm run build' }]);
  expect(await fs.readdir('.')).toContain('node_modules');
});

test('a new site needs a page', async () => {
  await createSite();
  const { model, prompts } = script(['I have a question.']);
  const task = await prepare({ id: 'setup', title: 'Create the docs site', kind: 'create' });
  await expect(run(task, { model })).rejects.toThrow('I have a question.');
  expect(prompts[0]).not.toContain('The owner says');
});

test('writes the conventions where `AGENTS.md` links to', async () => {
  const { repo } = await setup();
  await repo.write({ 'site/CLAUDE.md': 'Rules of the site.\n' });
  await fs.symlink('CLAUDE.md', 'AGENTS.md');
  await repo.commit('docs: add guides');
  const { model } = script([bash("echo '## Writing docs' >> site/AGENTS.md"), 'A\n\nB']);
  const task = await prepare({ id: 'setup', title: 'Set up', kind: 'init' });
  const { files, leftOut } = await run(task, { model });
  expect(files.map(({ path, content }) => [path, decode(content)])).toEqual([
    ['site/CLAUDE.md', 'Rules of the site.\n## Writing docs\n'],
  ]);
  expect(leftOut).toEqual([]);
});

test('says when the agent was stopped', async () => {
  const { repo, task } = await setup();
  await repo.write({
    'site/factory.config.ts': `
import { isStepCount } from 'ai';
${config('agent: (settings) => ({ ...settings, stopWhen: isStepCount(1) })')}`,
  });
  const { model } = script([edit('client.mdx', 'createClient', 'openClient')]);
  const result = await run(await prepare(task), { model });
  expect(result).toMatchObject({ incomplete: true, title: 'Update the docs' });
  expect(result.files).toHaveLength(1);
});

test('a service that calls the model itself works with what the model of `run()` gets', async () => {
  const { repo, task } = await setup("checks: ['exit 1']");
  await repo.write({
    'site/factory.config.ts': `
import { jsonSchema, tool } from 'ai';
${config(`checks: ['exit 1'], tools: () => ({ ticket: tool({
  description: () => 'Read a ticket.',
  inputSchema: jsonSchema({ type: 'object', properties: { id: { type: 'number' } } }),
  execute: async ({ id }) => ({ id, date: new Date(0), none: undefined }),
}) })`)}`,
  });
  await repo.commit('chore: add a tool');
  const prepared = await prepare(task);
  const calls = [
    call('1', 'ticket', { id: 1 }),
    call('2', 'read', { file_path: 'src/client.ts' }),
    call('3', 'read', { file_path: 'none' }),
    call('4', 'edit', { file_path: 'src/client.ts' }),
    call('5', 'bash', { command: 'echo a >> site/content/client.mdx; exit 2' }),
  ];
  const answers: Part[][] = [calls];
  for (let i = 0; i < 2; i++) answers.push([{ type: 'text', text: 'A\n\nB' }]);
  const model = createModel({ answer: () => answers.shift()! });
  const { tokens: _, ...result } = await run(prepared, { model });
  const [first, second, third] = model.doStreamCalls;
  await repo.git('checkout', '--', '.');

  const step = (state: RunState): RunState => JSON.parse(JSON.stringify(state));
  let state = step((await start(prepared, () => {})).state);
  expect(first.prompt).toMatchObject([
    { role: 'system', content: state.instructions },
    { role: 'user', content: [{ type: 'text', text: state.prompt }] },
  ]);
  // the service adds `delegate` itself
  expect(
    Object.entries(state.tools).map(([name, tool]) => ({ type: 'function', name, ...tool })),
  ).toEqual(first.tools!.filter(({ name }) => name !== delegate.name));

  const parsed = calls.map(({ input, ...call }) => ({ ...call, input: JSON.parse(input) }));
  const outputs = await callTools(state.ownTools, parsed);
  const expected: Record<string, unknown> = {};
  for (const part of second.prompt.at(-1)!.content as { toolCallId: string; output: unknown }[])
    expected[part.toolCallId] = part.output;
  expect(outputs).toEqual(expected);

  state = step(await finishRound(state, { text: 'A\n\nB', incomplete: false }, () => {}));
  expect(third.prompt.at(-1)).toMatchObject({ content: [{ type: 'text', text: state.prompt }] });
  state = step(await finishRound(state, { text: 'A\n\nB', incomplete: false }, () => {}));
  expect(state.prompt).toBeUndefined();
  const { tokens: __, ...same } = state.result;
  expect(same).toEqual(result);
});

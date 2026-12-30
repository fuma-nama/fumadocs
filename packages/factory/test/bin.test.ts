import { execFile } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect, onTestFinished, test } from 'vitest';
import { prepare } from '@/prepare';
import { start } from '@/round';
import { config, createCode, createRepo, page } from './utils';

const bin = path.resolve(import.meta.dirname, '../dist/bin.js');

/** runs a command of the built package in the current directory */
const factory = (args: string[], env?: Record<string, string>) =>
  promisify(execFile)(process.execPath, [bin, ...args], { env: { ...process.env, ...env } })
    .then((out) => ({ ...out, code: 0 }))
    .catch((error: { stdout: string; stderr: string; code: number }) => error);

test('an unknown command fails', async () => {
  const { code, stderr } = await factory(['upgrade']);
  expect(code).toBe(1);
  expect(stderr).toContain('unknown command: upgrade\n\nUsage:');
});

/** a repository with a push of code, and a GitHub API with the pull requests that `open()` adds */
async function setupPush() {
  const repo = await createRepo({ 'site/content/index.mdx': page('Home') });
  const before = (await repo.git('rev-parse', 'HEAD')).trim();
  await repo.write({ 'src/a.ts': 'export const a = 1;\n' });
  const after = await repo.commit('feat: a');
  const pulls: object[] = [];
  const server = createServer(({ url = '' }, res) => {
    const [, number] = /^\/repos\/acme\/docs\/(?:issues|pulls)\/(\d+)$/.exec(url) ?? [];
    let body: unknown = [];
    if (number) body = pulls[Number(number) - 1];
    else if (url.startsWith('/repos/acme/docs/pulls?')) body = pulls;
    else if (url.startsWith('/repos/acme/docs/commits/')) body = { sha: after };
    res.setHeader('content-type', 'application/json').end(JSON.stringify(body));
  }).listen();
  onTestFinished(() => void server.close());
  await once(server, 'listening');
  await repo.write({ 'bin/event.json': JSON.stringify({ before, after }) });
  const env = {
    GITHUB_EVENT_NAME: 'push',
    GITHUB_EVENT_PATH: path.join(repo.git.root, 'bin/event.json'),
    GITHUB_API_URL: `http://localhost:${(server.address() as AddressInfo).port}`,
    GITHUB_REPOSITORY: 'acme/docs',
    GITHUB_TOKEN: '',
    GH_TOKEN: 'x',
  };
  const open = (ref: string) =>
    pulls.push({
      number: pulls.length + 1,
      title: 'docs: earlier',
      state: 'open',
      html_url: `https://github.com/acme/docs/pull/${pulls.length + 1}`,
      pull_request: {},
      head: { ref, sha: after, repo: { full_name: 'acme/docs' } },
      base: { ref: 'main', sha: before },
    });
  return { ...repo, before, after, open, env };
}

test('`prepare` writes the task of a push', async () => {
  const { git, write, read, commit, before, after, env } = await setupPush();
  expect(await factory(['prepare', '--out', '../bin/task.json'], env)).toMatchObject({ code: 0 });
  expect(JSON.parse(await read('bin/task.json'))).toEqual({
    id: 'changes',
    title: 'Update the docs for recent changes',
    push: true,
    range: { from: before, to: after },
    code: [],
    change: expect.stringContaining('+export const a = 1;'),
    base: after,
    files: ['site/content/**', '!**/.git*', '!**/.git*/**'],
    site: 'site',
    branch: expect.stringMatching(/^docs-factory\/changes\.\w+$/),
    target: 'main',
    draft: true,
    limits: { steps: 2000, minutes: 60, spend: 5 },
    schedule: {},
  });

  await write({ 'site/content/index.mdx': page('Home', 'Shorter.') });
  const docs = await commit('docs: shorten');
  // the task from before isn't the answer to another event
  const nothing = 'the commits change no code, or `sync` is off, so there is nothing to do\n';
  for (const [event, stdout] of [
    [{ before: after, after: docs }, nothing],
    [{}, 'the event asks for nothing\n'],
  ]) {
    await write({ 'bin/event.json': JSON.stringify(event), 'bin/task.json': '{}' });
    const args = ['prepare', '--out', '../bin/task.json'];
    expect(await factory(args, env)).toMatchObject({ code: 0, stdout });
    await expect(read('bin/task.json')).rejects.toThrow('ENOENT');
  }
  const {
    dir,
    before: from,
    after: head,
  } = await createCode(git.root, { 'b.ts': 'export const b = 1;\n' });
  const code = ['--code', '../bin/acme/sdk', '--since', 'HEAD~1', '--out', '../bin/task.json'];
  expect(await factory(['prepare', ...code], env)).toMatchObject({ code: 0 });
  expect(JSON.parse(await read('bin/task.json'))).toMatchObject({
    code: [{ repository: 'acme/sdk', dir, range: { from, to: head } }],
    change: expect.stringContaining('+export const b = 1;'),
    base: docs,
  });
  // the commits that an event names are of the clone with the same name
  const push = { repository: 'Acme/sdk', before: from, after: head };
  await write({ 'bin/event.json': JSON.stringify({ client_payload: push }) });
  const dispatch = { ...env, GITHUB_EVENT_NAME: 'repository_dispatch' };
  code.splice(2, 2);
  expect(await factory(['prepare', ...code], dispatch)).toMatchObject({ code: 0 });
  expect(JSON.parse(await read('bin/task.json'))).toMatchObject({
    code: [{ repository: 'acme/sdk', dir, range: { from, to: head } }],
  });
  await write({ 'bin/result.json': '{}' });
  const args = ['run', '--since', after, '--out', '../bin/result.json'];
  expect(await factory(args)).toMatchObject({ code: 0, stdout: nothing });
  await expect(read('bin/result.json')).rejects.toThrow('ENOENT');
});

test('a push starts nothing when `sync` is off, and it still starts by hand', async () => {
  const { write, read, env } = await setupPush();
  await write({
    'site/factory.config.ts': config(`include: ['site/content'], jobs: { sync: false }`),
  });
  const args = ['prepare', '--out', '../bin/task.json'];
  expect(await factory(args, env)).toMatchObject({ code: 0 });
  await expect(read('bin/task.json')).rejects.toThrow('ENOENT');
  expect(await factory([...args, '--job', 'sync'], env)).toMatchObject({ code: 0 });
  expect(JSON.parse(await read('bin/task.json'))).toMatchObject({
    id: 'changes',
    change: expect.stringContaining('+export const a = 1;'),
    schedule: { sync: null },
  });
});

test('mixed pushes name existing documentation work but not ignored pages or other sites', async () => {
  const { git, write, commit } = await createRepo({
    'site/factory.config.ts': config(
      `include: ['site/content', 'blog/content'], ignore: ['site/content/generated.mdx']`,
    ),
    'blog/factory.config.ts': '',
    'site/content/old.mdx': page('Old'),
    'site/content/gone.mdx': page('Removed'),
  });
  const from = (await git('rev-parse', 'HEAD')).trim();
  await git('mv', 'site/content/old.mdx', 'site/content/new.mdx');
  await write({
    'site/content/gone.mdx': null,
    'site/content/changed.mdx': page('Updated'),
    'site/content/generated.mdx': page('Generated'),
    'blog/content/unrelated.mdx': page('Other site'),
  });
  const task = { id: 'changes', title: 'Update the docs', range: { from } };
  await commit('docs');
  expect(await prepare(task)).toBeUndefined();
  await write({ 'src/a.ts': 'export const a = 1;\n' });
  await commit('code');
  const change = (await prepare(task))!.change!;
  expect(change).toContain('site/content/old.mdx → site/content/new.mdx');
  expect(change).toContain('site/content/gone.mdx');
  expect(change).toContain('site/content/changed.mdx');
  expect(change).not.toMatch(/generated.mdx|unrelated.mdx/);
  expect(change).toContain('+export const a = 1;');
});

test('a fork is read only as a verified diff, never checked out', async () => {
  const origin = await createRepo({});
  const from = (await origin.git('rev-parse', 'HEAD')).trim();
  await origin.write({ 'src/pr.ts': 'export const proposal = true;\n' });
  const to = await origin.commit('proposal');
  await origin.git('update-ref', 'refs/pull/42/head', to);
  const { git } = await createRepo({});
  await git('remote', 'add', 'origin', origin.git.root);
  const current = await git('rev-parse', 'HEAD');
  const task = { id: 'pr-42', title: 'Proposed', fork: 42, range: { from, to } };
  const prepared = await prepare(task);
  expect(prepared?.files).toEqual([]);
  expect(prepared?.change).toContain('proposal = true');
  expect(prepared?.pull).toBeUndefined();
  const { state } = await start(prepared!, () => {});
  expect(state.prompt).toContain('proposal = true');
  expect(await git('rev-parse', 'HEAD')).toBe(current);
  await origin.git('update-ref', 'refs/pull/42/head', from);
  await expect(prepare(task)).rejects.toThrow('Could not verify the head of #42');
  await expect(prepare({ ...task, fork: 43, range: { from, to: 'a'.repeat(40) } })).rejects.toThrow(
    'Could not verify the head of #43',
  );
});

test('`prepare` continues only the pull requests of its docs site', async () => {
  const { write, read, commit, open, env } = await setupPush();
  for (const ref of [
    'docs-factory/changes.a',
    'docs-factory/apps/blog/changes.b',
    'docs-factory/site/changes.c',
  ])
    open(ref);
  const prepare = async (...args: string[]) => {
    await write({ 'bin/task.json': '{}' });
    const { stdout } = await factory(['prepare', ...args, '--out', '../bin/task.json'], env);
    return read('bin/task.json').then(
      (task) => JSON.parse(task).pull?.branch,
      () => stdout,
    );
  };
  const nothing = 'the event asks for nothing\n';

  // the only docs site of a repository, in a folder, with two configs
  await write({ 'site/factory.config.mts': config('') });
  await commit('chore: a second config');
  expect(await prepare()).toBe('docs-factory/changes.a');
  expect(await prepare('--issue', '1')).toBe('docs-factory/changes.a');
  for (const issue of ['2', '3']) expect(await prepare('--issue', issue)).toBe(nothing);

  await write({ 'apps/blog/factory.config.ts': config('') });
  await commit('feat: add the blog');
  expect(await prepare()).toBe('docs-factory/site/changes.c');
  expect(await prepare('--issue', '3')).toBe('docs-factory/site/changes.c');
  // a comment on the pull request of another docs site
  for (const issue of ['1', '2']) expect(await prepare('--issue', issue)).toBe(nothing);
});

test('the docs sites of a repository continue one upgrade', async () => {
  const { git, write, read, commit, open, env } = await setupPush();
  await write({
    'apps/blog/factory.config.ts': "export default { source: [], include: ['apps/blog/**'] };\n",
  });
  await commit('feat: add the blog');
  const prepare = async (site: string, ...args: string[]) => {
    process.chdir(path.join(git.root, site));
    const out = path.join(git.root, 'bin/task.json');
    expect(await factory(['prepare', ...args, '--out', out], env)).toMatchObject({ code: 0 });
    const { branch, pull } = JSON.parse(await read('bin/task.json'));
    return pull?.branch ?? branch;
  };

  for (const site of ['site', 'apps/blog'])
    expect(await prepare(site, '--job', 'upgrade')).toMatch(/^docs-factory\/upgrade\.\w+$/);
  open('docs-factory/upgrade.a');
  for (const site of ['site', 'apps/blog']) {
    expect(await prepare(site, '--job', 'upgrade')).toBe('docs-factory/upgrade.a');
    // a comment on it
    expect(await prepare(site, '--issue', '1')).toBe('docs-factory/upgrade.a');
  }
});

test('a command that fails leaves the reason in `--out`', async () => {
  const { write, read } = await createRepo({ 'site/content/index.mdx': page('Home') });
  const failure = async (...args: string[]) => {
    const { code } = await factory([...args, '--out', '../out.json']);
    return { code, ...JSON.parse(await read('out.json')) };
  };
  expect(await failure('run', '--since', 'nope')).toEqual({
    code: 1,
    error: expect.stringContaining('unknown commit: nope'),
  });
  expect(await failure('run', '--minutes', '5')).toEqual({
    code: 1,
    error: expect.stringContaining("Unknown option '--minutes'"),
  });
  // instead of the task of the event
  expect(await failure('run', '--issue=')).toEqual({
    code: 1,
    error: '`--since`, `--issue`, `--request` and `--job` need a value',
  });

  // the other commands refuse the file, and pass the reason on
  await write({ 'failed.json': '{ "error": "CMS_TOKEN is not set" }' });
  for (const args of [
    ['prepare', '../failed.json'],
    ['run', '../failed.json'],
    ['publish', '../failed.json', '../failed.json'],
  ])
    expect(await failure(...args)).toEqual({
      code: 1,
      error: '`../failed.json` is from a command that failed: CMS_TOKEN is not set',
    });

  await write({
    'site/factory.config.ts': `setTimeout(() => { throw new Error('the CMS closed the connection') });
await new Promise(() => setTimeout(() => {}, 5000));
${config('')}`,
  });
  expect(await failure('run', '--request', 'Do it')).toEqual({
    code: 1,
    error: 'the CMS closed the connection',
  });

  // Node.js ends without an error when nothing is left to run
  await write({ 'site/factory.config.ts': `await new Promise(() => {});\n${config('')}` });
  expect(await failure('run', '--request', 'Do it')).toEqual({
    code: 1,
    error: 'the site waits for something that never comes',
  });

  await write({ 'site/factory.config.ts': "throw new Error('\\x1b[31mno key\\x1b[0m');\n" });
  const { error } = await failure('run', '--request', 'Do it');
  expect(error).toMatch(/: no key$/);
});

test('an agent that waits for nothing ends with the time of the run', async () => {
  await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/factory.config.ts': `import fs from 'node:fs';
import { MockLanguageModelV4 } from 'ai/test';
${config(`limits: { minutes: 0.05 }, model: new MockLanguageModelV4({
  doStream() {
    fs.writeFileSync('content/install.mdx', ${JSON.stringify(page('Install'))});
    return new Promise(() => {});
  },
})`)}`,
  });
  const { code, stdout } = await factory(['run', '--request', 'Do it']);
  expect(code).toBe(0);
  expect(stdout).toContain('The run reached `limits.minutes`.');
  expect(stdout).toContain('Changed files:\n- site/content/install.mdx\n');
});

test('`run` lists the files that it changed, and those it left out', async () => {
  await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/factory.config.ts': `import fs from 'node:fs';
import { convertArrayToReadableStream, MockLanguageModelV4 } from 'ai/test';
${config(`model: new MockLanguageModelV4({
  async doStream() {
    fs.writeFileSync('content/install.mdx', ${JSON.stringify(page('Install'))});
    fs.writeFileSync('../README.md', '');
    return { stream: convertArrayToReadableStream([
      { type: 'text-start', id: '1' },
      { type: 'text-delta', id: '1', delta: 'A title\\n\\nA summary.' },
      { type: 'text-end', id: '1' },
      { type: 'finish', finishReason: { unified: 'stop' }, usage: { inputTokens: {}, outputTokens: {} } },
    ]) };
  },
})`)}`,
  });
  const { stdout } = await factory(['run', '--request', 'Do it']);
  expect(stdout).toContain(`# A title

A summary.

The run also changed files that it isn't allowed to change, so these edits are left out: \`README.md\`. To allow them, add the files to \`include\` in \`factory.config.ts\`.

### Checks

- \`npx --no @fumadocs/factory check\`: passed

Changed files:
- site/content/install.mdx
`);
});

test('`tool` only loads the config for its tools, and ends with its time', async () => {
  const { write, read } = await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/factory.config.ts': `import { jsonSchema, tool } from 'ai';
import fs from 'node:fs';
fs.writeFileSync('../loaded', '');
${config(`tools: () => ({ wait: tool({
  inputSchema: jsonSchema({ type: 'object' }),
  execute: () => new Promise((resolve) => setTimeout(resolve, 60_000)),
}) })`)}`,
  });
  const call = async (toolName: string, input: object, seconds: number) => {
    await write({
      'round.json': '{ "ownTools": ["wait"] }',
      'calls.json': JSON.stringify({ calls: [{ toolCallId: '1', toolName, input }], seconds }),
    });
    await factory(['tool', '../round.json', '../calls.json', '--out', '../out.json']);
    return JSON.parse(await read('out.json'));
  };
  expect(await call('bash', { command: 'ls' }, 60)).toEqual({
    1: { type: 'text', value: 'calls.json\nnode_modules\nround.json\nsite\n' },
  });
  const late = (seconds: number) => ({ error: `the tools took longer than ${seconds} seconds` });
  expect(await call('bash', { command: 'echo a; sleep 60' }, 1)).toEqual(late(1));
  await expect(read('loaded')).rejects.toThrow('ENOENT');
  expect(await call('wait', {}, 3)).toEqual(late(3));
  expect(await read('loaded')).toBe('');
});

test('`publish` works as a file without packages', async () => {
  // with no `node_modules` that Node.js could find
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'factory-publish-'));
  onTestFinished(() => fs.rm(dir, { recursive: true }));
  const base = 'a'.repeat(40);
  const limits = {};
  const task = { id: 'a', title: 'A', base, files: [], branch: 'main', draft: true, limits };
  const tokens = { input: 0, cached: 0, output: 0 };
  const result = { title: 'A', summary: '', files: [], checks: [], incomplete: false, tokens };
  await fs.writeFile(path.join(dir, 'task.json'), JSON.stringify(task));
  await fs.writeFile(path.join(dir, 'result.json'), JSON.stringify(result));
  await fs.copyFile(
    path.resolve(import.meta.dirname, '../dist/publish.js'),
    path.join(dir, 'publish.mjs'),
  );
  const { stderr } = await promisify(execFile)(
    process.execPath,
    ['publish.mjs', 'task.json', 'result.json'],
    { cwd: dir },
  ).catch((error: { stderr: string }) => error);
  expect(stderr).toContain("the branch `main` doesn't start with `docs-factory/`");
});

import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect, onTestFinished, test } from 'vitest';
import { config, createRepo, page } from './utils';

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

test('`check` fails when there are problems', async () => {
  const { write } = await createRepo({ 'site/content/index.mdx': page('Home') });
  expect(await factory(['check'])).toMatchObject({ code: 0, stdout: '' });
  // prints when it loads
  const site = `${config('')}console.log('a'); console.info('b'); process.stdout.write('c\\n');`;
  await write({
    'site/content/index.mdx': page('Home', '[a](/docs/none)'),
    'site/factory.config.ts': site,
  });
  expect(await factory(['check'])).toMatchObject({
    code: 1,
    stdout: 'site/content/index.mdx: the link `/docs/none` goes to no page\n',
  });
});

test('a site of Astro, whose data loads on demand', async () => {
  const { git, write } = await createRepo({
    'site/astro.config.mjs': 'export default {};\n',
    'site/content/index.mdx': page('Home', '[a](/docs/none)'),
    'site/data.ts': 'export const structuredData = { headings: [], contents: [] };\n',
  });
  await write({
    'site/source.ts': `
import { loader } from 'fumadocs-core/source';

const data = { title: 'Home', structuredData: async () => (await import('./data')).structuredData };
const absolutePath = '${git.root}/site/content/index.mdx';
export const source = loader(
  { files: [{ type: 'page', path: 'index.mdx', absolutePath, data }] },
  { baseUrl: '/docs' },
);
`,
  });
  expect(await factory(['check'])).toMatchObject({
    code: 1,
    stdout: 'site/content/index.mdx: the link `/docs/none` goes to no page\n',
  });
});

test('`prepare` writes the task of a push', async () => {
  const { git, write, read, commit } = await createRepo({ 'site/content/index.mdx': page('Home') });
  const before = (await git('rev-parse', 'HEAD')).trim();
  await write({ 'src/a.ts': 'export const a = 1;\n' });
  const after = await commit('feat: a');
  // no pull request is open
  const server = createServer((_, res) =>
    res.setHeader('content-type', 'application/json').end('[]'),
  ).listen();
  onTestFinished(() => void server.close());
  await once(server, 'listening');
  await write({ 'bin/event.json': JSON.stringify({ before, after }) });

  const env = {
    GITHUB_EVENT_NAME: 'push',
    GITHUB_EVENT_PATH: path.join(git.root, 'bin/event.json'),
    GITHUB_API_URL: `http://localhost:${(server.address() as AddressInfo).port}`,
    GITHUB_REPOSITORY: 'acme/docs',
    GITHUB_TOKEN: '',
    GH_TOKEN: 'x',
  };
  expect(await factory(['prepare', '--out', '../bin/task.json'], env)).toMatchObject({ code: 0 });
  expect(JSON.parse(await read('bin/task.json'))).toEqual({
    id: 'changes',
    title: 'Update the docs for recent changes',
    range: { from: before, to: after },
    change: expect.stringContaining('+export const a = 1;'),
    base: after,
    files: expect.arrayContaining(['site/*/**', 'site/content', '!**/package.json']),
    branch: expect.stringMatching(/^docs-factory\/changes\.\w+$/),
    target: 'main',
    draft: true,
    limits: { steps: 200, minutes: 60, spend: 5 },
  });

  await write({ 'site/content/index.mdx': page('Home', 'Shorter.') });
  const docs = await commit('docs: shorten');
  // the task from before isn't the answer to another event
  const nothing = 'the commits change no code, so there is nothing to do\n';
  for (const [event, stdout] of [
    [{ before: after, after: docs }, nothing],
    [{}, 'the event asks for nothing\n'],
  ]) {
    await write({ 'bin/event.json': JSON.stringify(event), 'bin/task.json': '{}' });
    const args = ['prepare', '--out', '../bin/task.json'];
    expect(await factory(args, env)).toMatchObject({ code: 0, stdout });
    await expect(read('bin/task.json')).rejects.toThrow('ENOENT');
  }
  await write({ 'bin/result.json': '{}' });
  const args = ['run', '--since', after, '--out', '../bin/result.json'];
  expect(await factory(args)).toMatchObject({ code: 0, stdout: nothing });
  await expect(read('bin/result.json')).rejects.toThrow('ENOENT');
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

  await write({ 'site/factory.config.ts': "throw new Error('\\x1b[31mno key\\x1b[0m');\n" });
  const { error } = await failure('run', '--request', 'Do it');
  expect(error).toMatch(/: no key$/);
});

test('a command that waits for nothing fails', async () => {
  const { read } = await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/factory.config.ts': 'export default { source: () => new Promise(() => {}) };\n',
  });
  const error = 'the command never finished, something in the site or a platform waits forever';
  expect(await factory(['check', '--out', '../out.json'])).toMatchObject({
    code: 1,
    stderr: `${error}\n`,
  });
  expect(JSON.parse(await read('out.json'))).toEqual({ error });
});

test('an agent that waits for nothing ends with the time of the run', async () => {
  await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/factory.config.ts': `import fs from 'node:fs';
${config(`model: 'a/b', limits: { minutes: 0.05 }, agent: () => ({
  stream() {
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
${config(`model: 'a/b', agent: () => ({
  async stream() {
    fs.writeFileSync('content/install.mdx', ${JSON.stringify(page('Install'))});
    fs.writeFileSync('../README.md', '');
    return { text: 'A title\\n\\nA summary.', finishReason: 'stop', stream: [] };
  },
})`)}`,
  });
  const { stdout } = await factory(['run', '--request', 'Do it']);
  expect(stdout).toContain(`# A title

A summary.

The agent also edited files that it isn't allowed to change, so these edits are left out: \`README.md\`. To allow them, add the files to \`include\` in \`factory.config.ts\`.

### Checks

- \`docs\`: passed

Changed files:
- site/content/install.mdx
`);
});

test('`tool` only loads the site for the tools of the config, and ends with its time', async () => {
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

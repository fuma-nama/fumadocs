import fs from 'node:fs/promises';
import path from 'node:path';
import type { ToolExecutionOptions } from 'ai';
import { expect, test } from 'vitest';
import { describeChange } from '@/change';
import { bash, createTools } from '@/tools';
import { createRepo, page } from './utils';

async function setup() {
  const repo = await createRepo({
    'src/client.ts': 'export function createClient() {}\n',
    'site/content/index.mdx': page('Home', 'Call `createClient()`, then `createClient()` again.'),
  });
  const tools = createTools(repo.git.root);
  const call = async (name: string, input: object) =>
    String(await tools[name].execute!(input, {} as ToolExecutionOptions<never>));
  return { repo, tools, call };
}

test('a shell in the root of the repository', async () => {
  const { repo, tools, call } = await setup();
  // without it, a model can look for the repository on the whole machine
  expect(tools.bash.description).toContain(`in \`${repo.git.root}\`, the root`);
  expect(await call('bash', { command: 'pwd' })).toBe(`${repo.git.root}\n`);
  expect(await call('bash', { command: 'git grep -n createClient -- src; echo oops >&2' })).toBe(
    'src/client.ts:1:export function createClient() {}\noops\n',
  );
  expect(await call('bash', { command: 'true' })).toBe('(no output)');
  expect(await call('bash', { command: 'echo no; exit 3' })).toBe('exit code 3\nno\n');
});

test('keeps the start and the end of a long output', async () => {
  const { output } = await bash('echo first; seq 1 20000; echo last', { cwd: '.' });
  expect(output.length).toBeLessThan(31_000);
  expect(output).toMatch(/^first\n1\n[\s\S]*\[\d+ characters left out\][\s\S]*\n20000\nlast\n$/);
  // the cuts are in the middle of an emoji
  const emojis = await bash(`node -e "process.stdout.write('a' + '🎉'.repeat(20000) + 'a')"`, {
    cwd: '.',
  });
  expect(emojis.output).toMatch(/^a🎉[\s\S]*🎉a$/u);
  expect(emojis.output.isWellFormed()).toBe(true);
});

test('says which hosts a command could not reach', async () => {
  const outputOf = async (text: string) =>
    (await bash(`cat <<'END'\n${text}\nEND`, { cwd: '.' })).output;
  const errors = [
    'npm error request to https://npm.acme.dev/x failed, reason: getaddrinfo EAI_AGAIN npm.acme.dev',
    'curl: (6) Could not resolve host: cdn.acme.dev',
    'There was an issue establishing a connection while requesting https://fonts.acme.dev/css2?family=Geist.',
  ];
  // the same one twice
  const output = await outputOf([...errors, errors[1]].join('\n'));
  expect(output).toContain(errors[2]);
  expect(output).toContain("can't reach npm.acme.dev, cdn.acme.dev, fonts.acme.dev, and");
  const others = 'getaddrinfo ENOTFOUND a.acme.dev\nSee https://acme.dev/docs\nerrno: EAI_AGAIN\n';
  expect(await outputOf(others.trimEnd())).toBe(others);
});

test('ends everything that a command started', async () => {
  await setup();
  const { output } = await bash('sleep 60 & echo $!', { cwd: '.' });
  const started = performance.now();
  const stopped = await bash('sleep 60 & echo $!; sleep 60', { cwd: '.', timeout: 0.2 });
  expect(stopped.failure).toBe('stopped after 0.2 seconds');
  const abort = new AbortController();
  const aborted = bash('sleep 60', { cwd: '.', signal: abort.signal });
  abort.abort();
  expect((await aborted).failure).toBe('stopped, the time of the run was up');
  const late = await bash('touch ran', { cwd: '.', signal: abort.signal });
  expect(late.failure).toBe('stopped, the time of the run was up');
  await expect(fs.access('ran')).rejects.toThrow();
  // one that left the process group, and keeps the output open after the command
  const script = `const child = require('child_process').spawn('sleep', ['60'], { detached: true, stdio: 'inherit' }); child.unref(); console.log(child.pid)`;
  const left = await bash(`node -e "${script}"`, { cwd: '.' });
  expect(left).toEqual({ output: expect.stringMatching(/^\d+\n$/) });
  process.kill(Number(left.output));
  expect(performance.now() - started).toBeLessThan(5000);
  for (const pid of [output, stopped.output])
    await expect
      .poll(() => bash(`kill -0 ${pid}`, { cwd: '.' }))
      .toHaveProperty('failure', 'exit code 1');
});

test('reads and edits files', async () => {
  const { call, repo } = await setup();
  const file_path = 'site/content/index.mdx';
  expect(await call('read', { file_path })).toContain('2\ttitle: Home\n');
  expect(await call('read', { file_path, offset: 2, limit: 1 })).toBe(
    '2\ttitle: Home\n(line 2 of 6)',
  );
  await expect(
    call('edit', { file_path, old_string: 'createClient', new_string: 'x' }),
  ).rejects.toThrow('2 times');
  await expect(call('edit', { file_path, old_string: 'nope', new_string: 'x' })).rejects.toThrow(
    'not in',
  );
  await call('edit', {
    file_path,
    old_string: 'createClient',
    new_string: '$&open',
    replace_all: true,
  });
  expect(await repo.read(file_path)).toContain('Call `$&open()`, then `$&open()` again.');
  await call('write', { file_path: 'site/content/guide/a.mdx', content: page('A') });
  expect(await repo.read('site/content/guide/a.mdx')).toBe(page('A'));
});

test('keeps the line endings of Windows', async () => {
  const { call, repo } = await setup();
  const file_path = 'site/content/windows.mdx';
  await repo.write({ [file_path]: 'one\r\ntwo\r\nthree\r\n' });
  await call('edit', { file_path, old_string: 'one\ntwo', new_string: 'one\nand\ntwo' });
  expect(await repo.read(file_path)).toBe('one\r\nand\r\ntwo\r\nthree\r\n');
});

test('describes commits', async () => {
  const { repo } = await setup();
  const from = (await repo.git('rev-parse', 'HEAD')).trim();
  await repo.write({
    'src/client.ts': 'export function openClient() {}\n',
    'src/large.ts': 'large();\n'.repeat(10_000),
    'src/minified.js': 'minified();'.repeat(10_000),
    'src/client.test.ts': 'test();\n',
    'pnpm-lock.yaml': 'lock\n',
    'site/content/index.mdx': page('Home'),
  });
  await repo.commit('feat: rename `createClient`\n\nMore.');
  await repo.write({ 'src/client.ts': 'export function connect() {}\n' });
  const ignore = ['site/content', '**/*.test.ts'];

  const change = await describeChange(repo.git, { from, to: 'HEAD' }, ignore);
  expect(change).toMatch(/- \w{7,} feat: rename `createClient`\nMore\./);
  expect(change).toContain('+export function openClient');
  expect(change).not.toMatch(/pnpm-lock|index\.mdx|client\.test|\+large|\+minified/);
  const command = /`(git diff .+) -- <file>`:\n\n- src\/minified\.js\n- src\/large\.ts\n$/.exec(
    change,
  )![1];
  expect((await bash(`${command} -- src/large.ts`, { cwd: repo.git.root })).output).toContain(
    '+large();',
  );

  expect(await describeChange(repo.git, { from }, ignore)).toContain('+export function connect');
  expect(await describeChange(repo.git, { from }, ['**/*'])).toBe('');
  await expect(describeChange(repo.git, { from: 'nope' }, [])).rejects.toThrow(
    'unknown commit: nope',
  );
  const other = (await repo.git('commit-tree', '-m', 'other root', 'HEAD^{tree}')).trim();
  // the history was replaced
  expect(await describeChange(repo.git, { from: other }, [])).toContain('+export function connect');
});

test('names that Git quotes, or that look like the header of a patch', async () => {
  const { repo } = await setup();
  await repo.write({ 'src/old.ts': 'export const old = 1;\n'.repeat(5), 'src/link': 'link();\n' });
  const from = await repo.commit('chore: start');
  const names = {
    'src/Plan b/x.ts': '+plan();',
    'src/a "b"\\c\t\x01.ts': '+quoted();',
    'src/a folder/': 'rename to src/a folder/new.ts',
    'src/link': 'new file mode 120000',
    'src/image.png': 'Binary files /dev/null and b/src/image.png differ',
  };
  await repo.write({
    'src/Plan b/x.ts': 'plan();\n',
    'src/a "b"\\c\t\x01.ts': 'quoted();\n',
    'src/old.ts': null,
    'src/a folder/new.ts': 'export const old = 1;\n'.repeat(5),
    'src/link': null,
    'src/image.png': '\0PNG',
  });
  await fs.symlink('client.ts', path.join(repo.git.root, 'src/link'));
  await repo.commit('feat: add files');

  const change = await describeChange(repo.git, { from, to: 'HEAD' }, []);
  for (const shown of Object.values(names)) expect(change).toContain(shown);
  // one name for both patches of a file that became a link
  expect(change).toContain('deleted file mode 100644');
  for (const name in names) {
    const others = await describeChange(repo.git, { from, to: 'HEAD' }, [name]);
    for (const [other, shown] of Object.entries(names))
      expect(others.includes(shown), name).toBe(other !== name);
  }
  expect(await describeChange(repo.git, { from, to: 'HEAD' }, Object.keys(names))).toBe('');
});

test('a large test hides no code, and lock files are left out', async () => {
  const { repo } = await setup();
  const from = (await repo.git('rev-parse', 'HEAD')).trim();
  await repo.write({
    'src/client.ts': 'client();\n'.repeat(4000),
    'src/client.test.ts': 'test();\n'.repeat(3000),
    'translations.lock.json': '{}\n',
    'aube-lock.yaml': '',
  });
  await repo.commit('feat: add client');
  const change = (await describeChange(repo.git, { from }, []))!;
  expect(change).toContain('+client();');
  expect(change).toContain('- src/client.test.ts\n');
  expect(change).not.toMatch(/\+test|lock/);
});

test('many commits are all in the list', async () => {
  const { repo } = await setup();
  const from = (await repo.git('rev-parse', 'HEAD')).trim();
  await repo.write({ 'src/a.ts': 'a();\n' });
  for (let i = 0; i < 40; i++) await repo.commit(`feat: change ${i}\n\n${'More. '.repeat(50)}`);
  const change = (await describeChange(repo.git, { from }, []))!;
  for (let i = 0; i < 40; i++) expect(change).toContain(`feat: change ${i}\n`);
  expect(change).toContain('Some messages are cut, see `git show -s <commit>`');
  expect(change.length).toBeLessThan(10_000);
});

test('a long message keeps what fits', async () => {
  const { repo } = await setup();
  const from = (await repo.git('rev-parse', 'HEAD')).trim();
  await repo.write({ 'src/a.ts': 'a();\n' });
  await repo.commit(`feat: a\n\n${'🎉'.repeat(5000)}`);
  for (let i = 0; i < 20; i++) await repo.commit(`fix: ${i}`);
  const change = (await describeChange(repo.git, { from }, []))!;
  expect(change).toMatch(/feat: a\n🎉{2000}/u);
  expect(change.isWellFormed()).toBe(true);
});

test('a change of many files names some of them', async () => {
  const { repo } = await setup();
  const from = (await repo.git('rev-parse', 'HEAD')).trim();
  const files: Record<string, string> = {};
  for (let i = 0; i < 400; i++) files[`src/${String(i).padStart(200, '0')}.ts`] = '';
  await repo.write(files);
  await repo.commit('chore: generate');
  const change = (await describeChange(repo.git, { from }, []))!;
  expect(change.length).toBeLessThan(90_000);
  const command = /\d+ more, see `(git diff .+)`\n$/.exec(change)![1];
  const { output } = await bash(`${command} | wc -l`, { cwd: repo.git.root });
  expect(output.trim()).toBe('400');
});

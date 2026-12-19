import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { factory } from '@fumadocs/cli/features/factory';
import { create, type Template } from '@/index';
import { feature } from '@/plugins/feature';

let tmp: string;

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'create-app-'));
  await fs.writeFile(
    path.join(tmp, '.gitconfig'),
    '[user]\n\tname = Test\n\temail = test@example.com\n',
  );
});

beforeEach(() => {
  // an identity for the commits, without the user's Git config
  vi.stubEnv('GIT_CONFIG_GLOBAL', path.join(tmp, '.gitconfig'));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf-8' }).trim();
const read = (file: string) => fs.readFile(file, 'utf-8');

for (const template of ['+next+fuma-docs-mdx', 'astro'] satisfies Template[]) {
  for (const monorepo of [false, true]) {
    test(`factory: ${template}, ${monorepo ? 'in a repository' : 'standalone'}`, async () => {
      const root = await fs.mkdtemp(path.join(tmp, 'root-'));
      if (monorepo) {
        await fs.writeFile(path.join(root, 'package.json'), '{ "private": true }');
        git(root, 'init', '-b', 'main');
        git(root, 'add', '-A');
        git(root, 'commit', '-m', 'monorepo');
      }
      const dest = path.join(root, monorepo ? 'apps/docs' : 'my-docs');
      const repo = monorepo ? root : dest;

      const { notes } = await create({
        outputDir: dest,
        template,
        packageManager: 'pnpm',
        initializeGit: true,
        log: () => {},
        plugins: [feature(factory, { workflow: true, model: 'example/model' })],
      });

      expect(notes).toContainEqual(expect.stringContaining('gh secret set AI_GATEWAY_API_KEY'));
      const config = await read(path.join(dest, 'factory.config.ts'));
      expect(config).toContain("model: 'example/model'");
      expect(config).toContain("checks: ['pnpm run types:check']");
      const workflow = await read(path.join(repo, '.github/workflows/docs-factory.yml'));
      expect(workflow.includes('directory: "apps/docs"')).toBe(monorepo);
      expect(workflow).toContain('install: pnpm i --frozen-lockfile');
      expect(git(repo, 'log', '--format=%s')).toBe(
        monorepo ? 'monorepo' : 'Initial commit from Create Fumadocs App',
      );
      // the initial commit has every file, the repository of a monorepo is left to its owner
      expect(git(repo, 'status', '--porcelain')).toBe(monorepo ? '?? .github/\n?? apps/' : '');
    });
  }
}

test('factory: keeps the files of the repository around the project', async () => {
  const root = await fs.mkdtemp(path.join(tmp, 'root-'));
  const workflow = path.join(root, '.github/workflows/docs-factory.yml');
  await fs.mkdir(path.dirname(workflow), { recursive: true });
  await fs.writeFile(workflow, '# the workflow of another app\n');
  git(root, 'init', '-b', 'main');

  const { notes } = await create({
    outputDir: path.join(root, 'apps/docs'),
    template: '+next+fuma-docs-mdx',
    packageManager: 'pnpm',
    initializeGit: true,
    log: () => {},
    plugins: [feature(factory, { workflow: true, model: 'example/model' })],
  });

  expect(await read(workflow)).toBe('# the workflow of another app\n');
  expect(notes[0]).toBe(
    'Kept the existing `../../.github/workflows/docs-factory.yml`. To overwrite it, run `npx @fumadocs/cli feature factory` in the project.',
  );
});

test('a failed initial commit keeps the repository and reports the error of Git', async () => {
  // Git without an identity
  const config = path.join(tmp, 'no-identity.gitconfig');
  await fs.writeFile(config, '[user]\n\tuseConfigOnly = true\n');
  vi.stubEnv('GIT_CONFIG_GLOBAL', config);
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  for (const name of [
    'GIT_AUTHOR_NAME',
    'GIT_AUTHOR_EMAIL',
    'GIT_COMMITTER_NAME',
    'GIT_COMMITTER_EMAIL',
    'EMAIL',
  ])
    vi.stubEnv(name, undefined);
  const dest = path.join(await fs.mkdtemp(path.join(tmp, 'root-')), 'my-docs');
  const { notes } = await create({
    outputDir: dest,
    template: '+next+fuma-docs-mdx',
    packageManager: 'pnpm',
    initializeGit: true,
    log: () => {},
    plugins: [feature(factory, { workflow: true, model: 'example/model' })],
  });
  expect(notes[0]).toMatch(
    /^Git couldn't make the initial commit:\n[^]*Please tell me who you are/,
  );
  // the repository stays, with the files staged
  expect(git(dest, 'status', '--porcelain')).toContain('A  package.json');
});

for (const succeeds of [true, false]) {
  test(`installed is ${succeeds} when the install ${succeeds ? 'succeeds' : 'fails'}`, async () => {
    const root = await fs.mkdtemp(path.join(tmp, 'root-'));
    await fakePnpm(root, succeeds);
    const { installed } = await create({
      outputDir: path.join(root, 'my-docs'),
      template: '+next+fuma-docs-mdx',
      packageManager: 'pnpm',
      installDeps: true,
      log: () => {},
    });
    expect(installed).toBe(succeeds);
  });
}

/** a `pnpm` on `PATH` that only exits */
async function fakePnpm(dir: string, succeeds: boolean) {
  const bin = path.join(dir, 'bin');
  await fs.mkdir(bin);
  await fs.writeFile(path.join(bin, 'pnpm'), `#!/bin/sh\nexit ${succeeds ? 0 : 1}\n`, {
    mode: 0o755,
  });
  vi.stubEnv('PATH', `${bin}${path.delimiter}${process.env.PATH}`);
}

/** runs the bin in `tmp` with `args`, without a terminal and with `prompts` in place of Clack's */
async function runBin(args: string[], prompts: Partial<typeof import('@clack/prompts')> = {}) {
  const { argv } = process;
  const cwd = process.cwd();
  process.argv = ['node', 'create-fumadocs-app', ...args];
  process.chdir(tmp);
  // the bin sets it without a terminal
  vi.stubEnv('ACCESSIBLE', '1');
  const stderr = vi.spyOn(console, 'error').mockImplementation(() => {});
  // the bin catches it and exits with 1, so the first call has the code
  const exit = vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
  const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  // the bin runs once per module instance
  vi.resetModules();
  vi.doMock('@clack/prompts', async (original) => ({ ...(await original()), ...prompts }));
  try {
    await import('@/bin').catch(() => {});
    return {
      code: exit.mock.calls[0]?.[0],
      stdout: stdout.mock.calls.join(''),
      stderr: stderr.mock.calls.join('\n'),
    };
  } finally {
    vi.doUnmock('@clack/prompts');
    process.argv = argv;
    process.chdir(cwd);
    for (const spy of [stderr, exit, stdout]) spy.mockRestore();
  }
}

test('factory: an invalid `--factory`', async () => {
  for (const model of ['', 'model']) {
    const { code, stderr } = await runBin(['my-docs', '--factory', model, '--yes']);
    expect(code).toBe(1);
    expect(stderr).toContain('invalid value for --factory: expected an id like provider/model');
  }
});

let folders = 0;
/** a new folder in `tmp`, lowercase like the bin makes project names */
async function folder() {
  const name = `project-${++folders}`;
  await fs.mkdir(path.join(tmp, name));
  return name;
}

/** a folder with a file of the user */
async function userFolder() {
  const dir = await folder();
  await fs.writeFile(path.join(tmp, dir, 'package.json'), '{ "name": "mine" }');
  return dir;
}

test('refuses a folder with files with --yes and in CI', async () => {
  for (const [args, ci] of [
    [['--yes'], undefined],
    [[], '1'],
  ] as const) {
    vi.stubEnv('CI', ci);
    const dir = await userFolder();
    const { code, stdout } = await runBin([dir, ...args]);
    expect(code).toBe(1);
    expect(stdout).toContain('is not empty');
    expect(await fs.readdir(path.join(tmp, dir))).toEqual(['package.json']);
  }
});

test('a declined deletion creates nothing', async () => {
  vi.stubEnv('CI', undefined);
  const dir = await userFolder();
  const confirm = vi.fn(async () => false);
  const { code } = await runBin([dir, '--template', '+next+fuma-docs-mdx'], {
    confirm,
    multiselect: async () => [],
  });
  expect(code).toBe(0);
  expect(confirm).toHaveBeenLastCalledWith(
    expect.objectContaining({ message: expect.stringContaining('(keeps .git)') }),
  );
  expect(await fs.readdir(path.join(tmp, dir))).toEqual(['package.json']);
  expect(await read(path.join(tmp, dir, 'package.json'))).toBe('{ "name": "mine" }');
});

test('a folder with only .git is generated into, and keeps its repository', async () => {
  const dir = await folder();
  git(path.join(tmp, dir), 'init', '-b', 'main');
  git(path.join(tmp, dir), 'remote', 'add', 'origin', 'https://example.com/docs.git');
  const { code } = await runBin([dir, '--yes']);
  expect(code).toBe(0);
  expect(await read(path.join(tmp, dir, 'package.json'))).toContain(`"name": "${dir}"`);
  expect(git(path.join(tmp, dir), 'remote', 'get-url', 'origin')).toBe(
    'https://example.com/docs.git',
  );
});

test('a failed install is reported, with the install command in the next steps', async () => {
  const dir = await folder();
  await fakePnpm(path.join(tmp, dir), false);
  const { code, stdout } = await runBin([`${dir}/my-docs`, '--yes', '--install', '--pm', 'pnpm']);
  expect(code).toBe(0);
  expect(stdout).toContain('Project generated, but `pnpm install` failed');
  expect(stdout).toMatch(/cd [^\n]*my-docs[^]*pnpm install[^]*pnpm dev/);
});

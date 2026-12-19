import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { factory } from '@fumadocs/cli/features/factory';
import { create, type Template } from '@/index';
import { feature } from '@/plugins/feature';

let tmp: string;

beforeAll(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'create-app-'));
  // an identity for the commits, without the user's Git config
  const config = path.join(tmp, '.gitconfig');
  await fs.writeFile(config, '[user]\n\tname = Test\n\temail = test@example.com\n');
  vi.stubEnv('GIT_CONFIG_GLOBAL', config);
});

afterAll(async () => {
  vi.unstubAllEnvs();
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

test('reports a failed initial commit', async () => {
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
  try {
    const { notes } = await create({
      outputDir: dest,
      template: '+next+fuma-docs-mdx',
      packageManager: 'pnpm',
      initializeGit: true,
      log: () => {},
      plugins: [feature(factory, { workflow: true, model: 'example/model' })],
    });
    expect(notes[0]).toContain("Git couldn't make the initial commit");
  } finally {
    vi.unstubAllEnvs();
    vi.stubEnv('GIT_CONFIG_GLOBAL', path.join(tmp, '.gitconfig'));
  }
});

/** what the bin prints to stderr before it exits with 1, run in `tmp` with `args` and without a terminal */
async function binError(args: string[]): Promise<string> {
  const { argv } = process;
  const cwd = process.cwd();
  process.argv = ['node', 'create-fumadocs-app', ...args];
  process.chdir(tmp);
  // the bin sets it without a terminal
  vi.stubEnv('ACCESSIBLE', '1');
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const exit = vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
  // the intro
  const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  // the bin runs once per module instance
  vi.resetModules();
  try {
    await expect(import('@/bin')).rejects.toThrow('exit 1');
    return error.mock.calls.join('\n');
  } finally {
    process.argv = argv;
    process.chdir(cwd);
    for (const spy of [error, exit, stdout]) spy.mockRestore();
  }
}

test('factory: an invalid `--factory`', async () => {
  for (const model of ['', 'model'])
    expect(await binError(['my-docs', '--factory', model, '--yes'])).toContain(
      'invalid value for --factory: expected an id like provider/model',
    );
});

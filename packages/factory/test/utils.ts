import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { onTestFinished } from 'vitest';
import { type Git, openGit } from '@/git';

export interface Repo {
  git: Git;
  /** writes files, `null` removes one */
  write: (files: Record<string, string | null>) => Promise<void>;
  read: (file: string) => Promise<string>;
  /** commits everything, and returns the sha */
  commit: (message: string) => Promise<string>;
}

/** a repository with a site in `site/`, which is the current directory during the test */
export async function createRepo(files: Record<string, string>): Promise<Repo> {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'factory-test-')));
  const cwd = process.cwd();
  onTestFinished(async () => {
    process.chdir(cwd);
    await fs.rm(root, { recursive: true, force: true });
  });
  const sh = (...args: string[]) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  sh('init', '-q', '-b', 'main');
  sh('config', 'user.name', 'test');
  sh('config', 'user.email', 'test@localhost');
  sh('config', 'commit.gpgsign', 'false');

  const write: Repo['write'] = async (files) => {
    for (const name in files) {
      const file = path.join(root, name);
      const content = files[name];
      if (content === null) {
        await fs.rm(file);
        continue;
      }
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, content);
    }
  };
  await write({
    '.gitignore': 'node_modules\nbin\n',
    'site/package.json': '{ "type": "module" }\n',
    'site/factory.vite.ts': `
import { fumadocsMdx } from 'fumadocs-mdx/vite';
export default { plugins: [fumadocsMdx()] };
`,
    'site/source.ts': source("{ baseUrl: '/docs' }"),
    'site/factory.config.ts': config(''),
    ...files,
    // the real one takes a second to start
    'node_modules/.bin/npx': `#!/bin/sh\nwhile [ "$1" != @fumadocs/factory ]; do shift; done; shift\nexec node '${path.resolve(import.meta.dirname, '../dist/bin.js').replaceAll("'", "'\\''")}' "$@"\n`,
  });
  await fs.chmod(path.join(root, 'node_modules/.bin/npx'), 0o755);
  for (const name of ['ai', 'fumadocs-core', 'fumadocs-mdx', 'react', 'vite'])
    await fs.symlink(
      path.resolve(import.meta.dirname, '../node_modules', name),
      path.join(root, 'node_modules', name),
    );
  process.chdir(path.join(root, 'site'));

  const repo: Repo = {
    git: await openGit(),
    write,
    read: (file) => fs.readFile(path.join(root, file), 'utf8'),
    async commit(message) {
      sh('add', '--all');
      sh('commit', '-q', '--allow-empty', '-m', message);
      return sh('rev-parse', 'HEAD');
    },
  };
  await repo.commit('first');
  return repo;
}

/** a repository in a folder that the one of the test ignores, with the commit before its files */
export async function createCode(root: string, files: Record<string, string>) {
  const dir = path.join(root, 'bin/acme/sdk');
  await fs.mkdir(dir, { recursive: true });
  const sh = (...args: string[]) =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const commit = (message: string) =>
    sh(
      ...['-c', 'user.name=a', '-c', 'user.email=a@localhost', '-c', 'commit.gpgsign=false'],
      ...['commit', '-q', '--allow-empty', '-m', message],
    );
  sh('init', '-q');
  sh('remote', 'add', 'origin', 'https://github.com/acme/sdk.git');
  commit('first');
  const before = sh('rev-parse', 'HEAD');
  for (const name in files) {
    await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await fs.writeFile(path.join(dir, name), files[name]);
  }
  sh('add', '--all');
  commit('feat: add files');
  return { dir, before, after: sh('rev-parse', 'HEAD') };
}

export const page = (title: string, body = '') => `---\ntitle: ${title}\n---\n\n${body}\n`;

/** `source.ts` with the options of `loader()` and `defineDocs()` */
export const source = (options: string, docs = "{ dir: 'content' }") => `
import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';

const docs = defineDocs(${docs});
export const source = loader(docs.toFumadocsSource(), ${options});
`;

/** `factory.config.ts` with more options */
export const config = (options: string) => `
import { source } from './source';
export default { source, include: ['site/content/**'], ${options} };
`;

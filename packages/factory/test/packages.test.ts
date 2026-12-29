import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { upgrade } from '@/integrations/upgrade';
import { build, install } from '@/packages';
import { createRepo, page } from './utils';

const { signal } = new AbortController();

afterEach(() => {
  vi.unstubAllGlobals();
});

/** a site with two packages, and what the registry and the changelogs say about them */
async function setup(
  latest: string,
  from: string,
  changelog: (name: string) => string | undefined,
  guide: (name: string) => string | undefined = () => undefined,
) {
  const dependencies = {
    'fumadocs-core': '17.0.0',
    'fumadocs-ui': 'npm:@fumadocs/base-ui@17.0.0',
    // of the project, npm doesn't know it
    'fumadocs-theme': 'workspace:*',
    react: '19.0.0',
  };
  const { git, write } = await createRepo({
    'site/package.json': JSON.stringify({ type: 'module', dependencies }),
    'site/content/index.mdx': page('Home'),
  });
  await fs.rm(path.join(git.root, 'node_modules/fumadocs-core'));
  const installed = (name: string) => JSON.stringify({ name, version: from });
  // hoisted, like in a workspace of npm
  await write({
    'node_modules/fumadocs-core/package.json': installed('fumadocs-core'),
    'node_modules/fumadocs-ui/package.json': installed('@fumadocs/base-ui'),
    'node_modules/fumadocs-theme/package.json': installed('fumadocs-theme'),
  });
  vi.stubGlobal('fetch', async (url: string) => {
    const name = /^https:\/\/registry\.npmjs\.org\/(.+)\/latest$/.exec(url)?.[1];
    if (name === 'fumadocs-theme') return new Response('', { status: 404 });
    if (name) return Response.json({ version: latest });
    const upgradeGuide = /^https:\/\/fumadocs\.dev\/docs\/(upgrade.*)\.md$/.exec(url)?.[1];
    const notes = upgradeGuide
      ? guide(upgradeGuide.slice(8) || 'index')
      : changelog(/\/main\/packages\/(.+)\/CHANGELOG\.md$/.exec(url)![1]);
    return new Response(notes, { status: notes === undefined ? 404 : 200 });
  });
}

test('asks for the new versions, with the notes of the releases in between', async () => {
  const shared = '### Shared change\n\n- In both.\n';
  const changelogs: Record<string, string> = {
    core: `# Changelog

## fumadocs-core@17.10.0

### Too new

## fumadocs-core@17.2.0

### \`old()\` is now \`next()\`

## not a release

${shared}
## fumadocs-core@17.1.0

### Faster

## fumadocs-core@17.0.0

### Installed already
`,
    'base-ui': `## @fumadocs/base-ui@17.2.0\n\n${shared}`,
  };
  await setup('17.2.0', '17.0.0', (name) => changelogs[name]);
  const request = (await upgrade(signal))!.prompt;
  expect(request).toContain(
    '- fumadocs-core: 17.0.0 to 17.2.0\n- fumadocs-ui: 17.0.0 to 17.2.0\n\n',
  );
  expect(request).toContain('is now `next()`');
  expect(request).toContain('### Faster');
  expect(request.split('### Shared change')).toHaveLength(2);
  expect(request).not.toMatch(/Too new|Installed already/);
});

test('a major version brings its guides instead of the release notes', async () => {
  const notes = (name: string) => `## fumadocs-${name}@18.0.0\n\n### Notes of ${name}\n`;
  const guides: Record<string, string> = { index: 'Steps', v17: 'To 17', v18: 'To 18' };
  await setup('18.0.0', '16.2.0', notes, (name) => guides[name]);
  const request = (await upgrade(signal))!.prompt;
  expect(request).toMatch(/Steps\nTo 17\nTo 18/);
  expect(request).not.toContain('Notes of');

  // the notes stay until every version has a guide
  await setup('18.0.0', '16.2.0', notes, (name) => (name === 'v18' ? undefined : guides[name]));
  expect((await upgrade(signal))?.prompt).toMatch(/To 17[^]+### Notes of core/);

  // without the core as its own dependency
  await setup('18.0.0', '17.2.0', notes, (name) => guides[name]);
  const dependencies = { 'fumadocs-ui': 'npm:@fumadocs/base-ui@17.2.0' };
  await fs.writeFile('package.json', JSON.stringify({ dependencies }));
  expect((await upgrade(signal))?.prompt).toMatch(/Steps\nTo 18\n?$/);
});

test('a package without a new major version keeps its notes next to a guide', async () => {
  const notes = (name: string) => `## fumadocs-${name}@18.0.0\n\n### Notes of ${name}\n`;
  await setup('18.0.0', '17.2.0', notes, (name) => `Guide ${name}`);
  await fs.writeFile(
    '../node_modules/fumadocs-core/package.json',
    JSON.stringify({ name: 'fumadocs-core', version: '18.0.0-beta.1' }),
  );
  const request = (await upgrade(signal))!.prompt;
  expect(request).toContain('Guide v18');
  expect(request).toContain('### Notes of core');
  expect(request).not.toContain('### Notes of base-ui');
});

test('guides are in the order of their versions', async () => {
  await setup(
    '18.0.0',
    '17.2.0',
    () => undefined,
    (name) => `Guide ${name}`,
  );
  // behind the core, which comes first
  await fs.writeFile(
    '../node_modules/fumadocs-ui/package.json',
    JSON.stringify({ name: '@fumadocs/base-ui', version: '16.2.0' }),
  );
  expect((await upgrade(signal))?.prompt).toMatch(/Guide index\nGuide v17\nGuide v18/);
});

test('keeps the newest notes of each package when they are too long', async () => {
  await setup(
    '17.2.0',
    '17.0.0',
    (name) =>
      `## ${name}@17.2.0\n\n### New in ${name}\n\n## ${name}@17.1.0\n\n### Old in ${name}\n\n${'- A change.\n'.repeat(6000)}`,
  );
  const request = (await upgrade(signal))!.prompt;
  expect(request).toContain('### New in core\n');
  expect(request).toContain('### New in base-ui\n');
  expect(request).not.toContain('### Old');
  expect(request).toContain('(the oldest notes are left out');
});

test.each(['alpha.9', 'beta.1', 'canary.20261201', 'rc.0'])(
  'from %s to the stable version',
  async (prerelease) => {
    const changelog = `## fumadocs-core@17.0.0\n\n### Stable\n\n## fumadocs-core@17.0.0-${prerelease}\n\n### Installed already\n`;
    await setup('17.0.0', `17.0.0-${prerelease}`, () => changelog);
    const request = (await upgrade(signal))!.prompt;
    expect(request).toContain(`- fumadocs-core: 17.0.0-${prerelease} to 17.0.0\n`);
    expect(request).toContain('### Stable');
    expect(request).not.toContain('Installed already');
  },
);

test.each([
  ['17.0.0', '17.0.0'],
  ['17.0.0-rc.10', '17.0.0-rc.9'],
])('nothing to update from %s to %s', async (from, to) => {
  await setup(to, from, () => undefined);
  expect(await upgrade(signal)).toBeUndefined();
});

test('installs the packages of the lockfile, like the project does', async () => {
  const { git, read } = await createRepo({
    'package.json': '{ "packageManager": "yarn@4.12.0" }',
    'yarn.lock': '',
    // left over
    'pnpm-lock.yaml': '',
    'node_modules/.bin/yarn': '#!/bin/sh\necho "$PWD|yarn $*" > log\n',
  });
  await fs.chmod(path.join(git.root, 'node_modules/.bin/yarn'), 0o755);
  await install(signal);
  expect(await read('log')).toBe(`${git.root}|yarn install --frozen-lockfile\n`);

  // Yarn Berry with `.yarnrc.yml` only, without `packageManager`
  const berry = await createRepo({
    'package.json': '{}',
    'yarn.lock': '',
    '.yarnrc.yml': 'nodeLinker: node-modules\n',
    'node_modules/.bin/yarn': '#!/bin/sh\necho "yarn $*" > log\n',
  });
  await fs.chmod(path.join(berry.git.root, 'node_modules/.bin/yarn'), 0o755);
  await install(signal);
  expect(await berry.read('log')).toBe('yarn install --frozen-lockfile\n');

  // npm workspace subfolder with a stray pnpm-workspace.yaml: must still use `npm ci` at `package-lock.json`
  const npm = await createRepo({
    'package.json': '{ "workspaces": ["site"] }',
    'package-lock.json': '{}',
    'pnpm-workspace.yaml': 'packages: [site]\n',
    'node_modules/.bin/npm': '#!/bin/sh\necho "$PWD|npm $*" > log\n',
  });
  await fs.chmod(path.join(npm.git.root, 'node_modules/.bin/npm'), 0o755);
  await install(signal);
  expect(await npm.read('log')).toBe(`${npm.git.root}|npm ci\n`);
});

test('no package manager', async () => {
  await createRepo({});
  await expect(install(signal)).rejects.toThrow('found no package manager');
});

test('reports the build command and its output on failure', async () => {
  await createRepo({});
  await expect(build('echo missing; exit 2', signal)).rejects.toThrow(
    '`echo missing; exit 2` failed: exit code 2\nmissing',
  );
});

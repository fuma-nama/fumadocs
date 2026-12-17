import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { upgrade } from '@/packages';
import { createRepo, page } from './utils';

const { signal } = new AbortController();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** a site with two packages, and a `pnpm` that updates them */
async function setup(version: string, from = '17.0.0') {
  const manifest = (version: string) =>
    JSON.stringify({
      type: 'module',
      scripts: { 'types:check': 'tsc' },
      dependencies: { 'fumadocs-core': version, '@fumadocs/base-ui': version, react: '19.0.0' },
    });
  const installed = `{ "name": "a", "version": "${version}" }`;
  const { git, write } = await createRepo({
    'pnpm-lock.yaml': '',
    'site/package.json': manifest(from),
    'site/content/index.mdx': page('Home'),
    'bin/pnpm': `#!/bin/sh
echo "pnpm $*" >> ../bin/log
if [ "$1" = run ]; then exit 0; fi
echo '${manifest(version)}' > package.json
for name in fumadocs-core @fumadocs/base-ui; do echo '${installed}' > ../node_modules/$name/package.json; done
`,
  });
  await fs.rm(path.join(git.root, 'node_modules/fumadocs-core'));
  // hoisted, like in a workspace of npm
  await write({
    'node_modules/fumadocs-core/package.json': `{ "version": "${from}" }`,
    'node_modules/@fumadocs/base-ui/package.json': `{ "version": "${from}" }`,
  });
  await fs.chmod(path.join(git.root, 'bin/pnpm'), 0o755);
  vi.stubEnv('PATH', `${path.join(git.root, 'bin')}:${process.env.PATH}`);
  return { log: () => fs.readFile(path.join(git.root, 'bin/log'), 'utf8') };
}

test('updates the packages, with the notes of the releases in between', async () => {
  const { log } = await setup('17.2.0');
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
  vi.stubGlobal('fetch', async (url: string) => {
    const name = /\/main\/packages\/(.+)\/CHANGELOG\.md$/.exec(url)![1];
    return new Response(changelogs[name]);
  });
  const request = (await upgrade(signal))!;
  expect(request).toContain('- fumadocs-core: 17.0.0 to 17.2.0\n- @fumadocs/base-ui: 17.0.0');
  expect(request).toContain('is now `next()`');
  expect(request).toContain('### Faster');
  expect(request.split('### Shared change')).toHaveLength(2);
  expect(request).not.toMatch(/Too new|Installed already/);
  expect(await log()).toBe('pnpm update --latest fumadocs-* @fumadocs/*\n');
});

test('keeps the newest notes of each package when they are too long', async () => {
  await setup('17.2.0');
  vi.stubGlobal('fetch', async (url: string) => {
    const name = url.includes('/base-ui/') ? '@fumadocs/base-ui' : 'fumadocs-core';
    return new Response(
      `## ${name}@17.2.0\n\n### New in ${name}\n\n## ${name}@17.1.0\n\n### Old in ${name}\n\n${'- A change.\n'.repeat(6000)}`,
    );
  });
  const request = (await upgrade(signal))!;
  expect(request).toContain('### New in fumadocs-core\n');
  expect(request).toContain('### New in @fumadocs/base-ui\n');
  expect(request).not.toContain('### Old');
  expect(request).toContain('(the oldest notes are left out');
});

test.each(['alpha.9', 'beta.1', 'canary.20261201', 'rc.0'])(
  'from %s to the stable version',
  async (prerelease) => {
    await setup('17.0.0', `17.0.0-${prerelease}`);
    const changelog = `## fumadocs-core@17.0.0\n\n### Stable\n\n## fumadocs-core@17.0.0-${prerelease}\n\n### Installed already\n`;
    vi.stubGlobal('fetch', async () => new Response(changelog));
    const request = (await upgrade(signal))!;
    expect(request).toContain(`- fumadocs-core: 17.0.0-${prerelease} to 17.0.0\n`);
    expect(request).toContain('### Stable');
    expect(request).not.toContain('Installed already');
  },
);

test.each([
  ['17.0.0', '17.0.0'],
  ['17.0.0-rc.10', '17.0.0-rc.9'],
])('nothing to update from %s to %s', async (from, to) => {
  await setup(to, from);
  expect(await upgrade(signal)).toBeUndefined();
});

test.each([
  [
    'a package manager that it has no commands for',
    { 'aube-lock.yaml': '' },
    "`aube` can't update",
  ],
  ['no package manager', {}, 'found no package manager'],
])('%s', async (_, files, message) => {
  await createRepo(files);
  await expect(upgrade(signal)).rejects.toThrow(message);
});

test('`packageManager` decides between several lockfiles', async () => {
  const { log } = await setup('17.2.0');
  await fs.writeFile('../deno.lock', '');
  await fs.writeFile('../package.json', '{ "packageManager": "pnpm@10.0.0" }');
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
  expect(await upgrade(signal)).toContain('17.0.0 to 17.2.0');
  expect(await log()).toContain('pnpm update');
});

test('an old version of pnpm', async () => {
  await setup('17.2.0');
  await fs.writeFile('../package.json', '{ "packageManager": "pnpm@6.35.1" }');
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
  expect(await upgrade(signal)).toContain('17.0.0 to 17.2.0');
});

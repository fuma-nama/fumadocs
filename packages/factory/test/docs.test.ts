import fs from 'node:fs/promises';
import { expect, test } from 'vitest';
import { loadConfig } from '@/config';
import { openDocs } from '@/docs';
import { config, createRepo, page, type Repo, source } from './utils';

const open = async ({ git }: Repo) => openDocs(git.root, await loadConfig());

/** the messages that an edit adds */
async function problemsOf(repo: Repo, files: Record<string, string | null>): Promise<string[]> {
  const before = new Set((await (await open(repo)).problems()).values());
  await repo.write(files);
  const added: string[] = [];
  for (const [message, key] of await (await open(repo)).problems())
    if (!before.has(key)) added.push(message);
  return added;
}

const createSite = () =>
  createRepo({
    'site/content/index.mdx': page('Home', '[old](/docs/nope) [install](/docs/guide/install)'),
    'site/content/guide/meta.json': '{ "pages": ["install"] }',
    'site/content/guide/install.mdx': page('Install', '[home](../index.mdx)'),
  });

test('reports new broken links, not the ones that were there', async () => {
  const repo = await createSite();
  const home = await repo.read('site/content/index.mdx');
  expect(
    await problemsOf(repo, {
      'site/content/index.mdx': `${home}\n[a](/docs/missing) [b](./missing.mdx) [c](./guide/install.mdx) [d](/blog/a) [e](/docs/guide/install/#run) [f](/docs/spec.json) [g](/docs/my%20file.pdf) [h](/docs/100%.pdf)`,
      'site/public/docs/spec.json': '{}',
      'site/public/docs/my file.pdf': '',
    }),
  ).toEqual([
    'site/content/index.mdx: the link `/docs/missing` goes to no page',
    'site/content/index.mdx: the link `./missing.mdx` goes to no page',
    'site/content/index.mdx: the link `/docs/100%.pdf` goes to no page',
  ]);
});

test('reports the links to a removed page', async () => {
  const repo = await createRepo({
    'site/content/index.mdx': page('Home', '[a](./old.mdx) [b](/docs/old?tab=1#run)'),
    'site/content/install.mdx': page('Install', '[b](/docs/old?tab=1#run)'),
    'site/content/old.mdx': page('Old'),
  });
  expect(await problemsOf(repo, { 'site/content/old.mdx': null })).toEqual([
    'site/content/index.mdx: the link `./old.mdx` goes to no page',
    'site/content/index.mdx: the link `/docs/old?tab=1#run` goes to no page',
    'site/content/install.mdx: the link `/docs/old?tab=1#run` goes to no page',
  ]);
});

test('reports pages that the sidebar misses', async () => {
  const repo = await createSite();
  expect(await problemsOf(repo, { 'site/content/guide/deploy.mdx': page('Deploy') })).toEqual([
    expect.stringContaining('site/content/guide/deploy.mdx: the page is not in the sidebar'),
  ]);
});

test.each([
  ['guide/meta.json', '{ "pages": [ }'],
  ['guide/install.mdx', page('Install', '<Callout>')],
  ['index.mdx', '---\ntitle: [\n---\n'],
])('a mistake in %s fails the load', async (file, content) => {
  const repo = await createSite();
  await repo.write({ [`site/content/${file}`]: content });
  await expect(open(repo).then((docs) => docs.problems())).rejects.toThrow(file);
});

test('lists the files of the sidebar with their titles', async () => {
  const repo = await createSite();
  await repo.write({
    'site/source.ts': `
import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';

const docs = defineDocs({ dir: 'content' });
const generated = { files: [{ type: 'page', path: 'api.mdx', data: { title: 'API' } }] };
export const source = loader(
  { docs: docs.toFumadocsSource(), generated },
  { baseUrl: '/docs', pageTree: { noRef: true } },
);
`,
  });
  const docs = await open(repo);
  expect(docs.files).toEqual(['site/content']);
  expect(docs.index).toBe(
    '- site/content/index.mdx: Home\n- site/content/guide/install.mdx: Install\n',
  );
});

test('locales and params', async () => {
  const i18n = "i18n: { defaultLanguage: 'en', languages: ['en', 'ja'] }";
  const repo = await createRepo({
    'site/source.ts': source(`{ baseUrl: '/docs', ${i18n} }`),
    'site/content/[framework]/install.mdx': `---
title: Install
staticParams:
  - framework: next
  - framework: astro
---
`,
    'site/content/index.mdx': page(
      'Home',
      '[a](/docs/setup) [b](/en/docs/setup) [c](/docs/install) [d](/en/docs/next/install)',
    ),
    'site/content/index.ja.mdx': page('ホーム', '[a](/docs/none)'),
    'site/content/setup.mdx': page('Setup'),
  });
  const docs = await open(repo);
  expect([...(await docs.problems()).keys()]).toEqual([]);
  // each file once, in the default language
  expect(docs.index.split('\n').sort()).toEqual([
    '',
    '- site/content/[framework]/install.mdx: Install',
    '- site/content/index.mdx: Home',
    '- site/content/setup.mdx: Setup',
  ]);
  expect(docs.translations).toEqual(['**/*.ja.*']);

  await repo.write({
    'site/source.ts': source(`{ baseUrl: '/docs', ${i18n.replace('] }', "], parser: 'dir' }")} }`),
    'site/content/en/index.mdx': page('Home'),
    'site/content/ja/index.mdx': page('ホーム'),
  });
  expect((await open(repo)).translations).toEqual(['site/content/ja']);
});

test('content at the root of a repository, between its code', async () => {
  const repo = await createRepo({
    'site/source.ts': source(
      "{ baseUrl: '/docs' }",
      "{ dir: '..', docs: { files: ['*.mdx', 'guide/**'] }, meta: { files: ['meta.json'] } }",
    ),
    'index.mdx': page('Home'),
    'guide/install.mdx': page('Install'),
  });
  const { files } = await open(repo);
  expect(files).not.toContain('');
  expect(files).toContain('**/*.{md,mdx}');
});

test('content behind a link, where the agent edits and Git finds it', async () => {
  const repo = await createRepo({ 'docs/guide/install.mdx': page('Install', '[a](/docs/none)') });
  await fs.symlink('../docs', 'content');
  const docs = await open(repo);
  expect(docs.files).toEqual(['docs']);
  expect(docs.index).toBe('- docs/guide/install.mdx: Install\n');
  expect([...(await docs.problems()).keys()]).toEqual([
    'docs/guide/install.mdx: the link `/docs/none` goes to no page',
  ]);
});

test('a function, and several loaders', async () => {
  const repo = await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/blog/index.mdx': page('Blog'),
    'site/blog.ts': source("{ baseUrl: '/blog' }", "{ dir: 'blog' }"),
    'site/factory.config.ts': `
import { source } from './source';
import { source as blog } from './blog';
export default { source: [async () => source, blog] };
`,
  });
  expect((await open(repo)).files).toEqual(['site/content', 'site/blog']);
});

test('modules that only a bundler knows', async () => {
  const repo = await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/style.css': 'a {}',
    'site/logo.png': 'png',
    'site/source.config.ts': 'export default {};\n',
    'node_modules/framework/package.json': '{ "main": "index.js" }',
    'node_modules/framework/cache.js': 'exports.cache = 1;\n',
    'site/factory.config.ts': `
import 'server-only';
import './style.css';
import logo from './logo.png';
import { cache } from 'framework/cache';
${config('include: [`${cache}`, typeof logo]')}`,
  });
  expect((await loadConfig()).include).toEqual(['1', 'string']);
  await repo.write({ 'site/factory.config.ts': 'export const a = 1;\n' });
  await expect(loadConfig()).rejects.toThrow('no default export with `source`');
  await repo.write({ 'site/factory.config.ts': "import './nope';\n" });
  await expect(loadConfig()).rejects.toThrow(/factory\.config\.ts.*nope/s);
  await repo.write({ 'site/factory.config.ts': null });
  await expect(loadConfig()).rejects.toThrow('no `factory.config.ts`');
});

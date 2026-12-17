import fs from 'node:fs/promises';
import { expect, test } from 'vitest';
import { loadConfig } from '@/config';
import { pageTree } from '@/site';
import { config, createRepo, page, type Repo, source } from './utils';

const treeOf = async ({ git }: Repo) => pageTree(git.root, await loadConfig());

test('pages of several loaders, also generated ones and those outside of the sidebar', async () => {
  const repo = await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/content/guide/meta.json': '{ "pages": ["install"] }',
    'site/content/guide/install.mdx': page('Install'),
    'site/content/guide/deploy.mdx': page('Deploy'),
    'site/api.ts': `
import { loader } from 'fumadocs-core/source';
const files = [{ type: 'page', path: 'users.mdx', data: { title: 'Users' } }];
export const getSource = async () => loader({ files }, { baseUrl: '/api' });
`,
    'site/factory.config.ts': `
import { getSource } from './api';
import { source } from './source';
export default { source: [source, getSource], include: [] };
`,
  });
  expect(await treeOf(repo)).toBe(`# Docs

- [Home](/docs): site/content/index.mdx
- Guide
  - [Install](/docs/guide/install): site/content/guide/install.mdx

Not in the sidebar:

- [Deploy](/docs/guide/deploy): site/content/guide/deploy.mdx

# Docs

- [Users](/api/users): generated

`);
});

test('the default language, with the files that Git finds behind a link', async () => {
  const i18n = "i18n: { defaultLanguage: 'en', languages: ['en', 'ja'] }";
  const repo = await createRepo({
    'docs/index.mdx': page('Home'),
    'docs/index.ja.mdx': page('ホーム'),
    'site/source.ts': source(`{ baseUrl: '/docs', ${i18n} }`),
  });
  await fs.symlink('../docs', 'content');
  expect(await treeOf(repo)).toBe('# Docs\n\n- [Home](/en/docs): docs/index.mdx\n\n');
});

test('loads what `factory.vite.ts` supports, and the current files each time', async () => {
  const repo = await createRepo({
    'site/style.css': 'a {}',
    'site/logo.png': 'png',
    'site/list.names': 'a,b',
    'site/factory.vite.ts': `
export default {
  plugins: [{
    name: 'names',
    transform: (code, id) => id.endsWith('.names') ? \`export default \${JSON.stringify(code.split(','))}\` : undefined,
  }],
};
`,
    'site/factory.config.ts': `
import './style.css';
import logo from './logo.png';
import names from './list.names';
export default { source: [], include: [...names, typeof logo] };
`,
  });
  expect((await loadConfig()).include).toEqual(['a', 'b', 'string']);
  await repo.write({ 'site/list.names': 'c' });
  expect((await loadConfig()).include).toEqual(['c', 'string']);
});

test.each([
  ['factory.config.ts', 'export const a = 1;\n', 'no default export with `source` and `include`'],
  ['factory.config.ts', "import './nope';\n", /can't load `factory\.config\.ts`.*nope/s],
  ['factory.config.ts', null, 'no `factory.config.ts`'],
  ['factory.vite.ts', "import './gone';\n", /can't load `factory\.config\.ts`.*gone/s],
  ['content/guide/meta.json', '{ "pages": [ }', 'meta.json'],
  ['content/index.mdx', '---\ntitle: [\n---\n', 'index.mdx'],
])('a mistake in %s: %j', async (file, content, message) => {
  const repo = await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/content/guide/meta.json': '{}',
    'site/factory.config.ts': config(''),
  });
  await repo.write({ [`site/${file}`]: content });
  await expect(treeOf(repo)).rejects.toThrow(message);
});

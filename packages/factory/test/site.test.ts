import fs from 'node:fs/promises';
import { expect, test } from 'vitest';
import { loadConfig } from '@/config';
import { checkPages, describePage, listPages } from '@/site';
import { config, createRepo, page, source } from './utils';

test('pages of several loaders, also generated ones and those outside of the sidebar', async () => {
  const repo = await createRepo({
    'site/content/index.mdx': page('Home'),
    'site/content/guide/meta.json': '{ "title": "Guides", "pages": ["install"] }',
    'site/content/guide/install.mdx':
      '---\ntitle: Install\ndescription: With npm.\nlevel: 2\n---\n\nIntro.\n\n## Use npm\n\nRun it.\n',
    'site/content/guide/deploy.mdx': page('Deploy'),
    'site/api.ts': `
import { loader } from 'fumadocs-core/source';
const structuredData = { headings: [], contents: [{ content: 'GET /users' }] };
const files = [{ type: 'page', path: 'users.mdx', data: { title: 'Users', structuredData } }];
export const getSource = async () => loader({ files }, { baseUrl: '/api' });
`,
    'site/factory.config.ts': `
import { getSource } from './api';
import { source } from './source';
export default { source: [source, getSource], include: [] };
`,
  });
  const site = await loadConfig();
  const { root } = repo.git;
  const guides = `- Guides, pages: 1
  - [Install](/docs/guide/install): With npm. (site/content/guide/install.mdx)

Not in the sidebar, pages: 1

- [Deploy](/docs/guide/deploy): (site/content/guide/deploy.mdx)`;
  expect(await listPages(root, site)).toBe(`- [Home](/docs): (site/content/index.mdx)
${guides}

- [Users](/api/users): (generated)`);
  expect(await listPages(root, site, { url: '/docs/guide/' })).toBe(guides);
  expect(await listPages(root, site, { folders: true })).toBe(
    '- Guides, pages: 1\n\nNot in the sidebar, pages: 1',
  );

  expect(await describePage(root, site, '/docs/guide/install?a=1#use-npm')).toMatch(
    /^# Install\n\n- url: \/docs\/guide\/install\n- file: site\/content\/guide\/install\.mdx\n- title: Install\n- description: With npm\.\n[^]*getText[^]*\nIntro\.\n\n## Use npm \(#use-npm\)\n\nRun it\.\n$/,
  );
  expect(await describePage(root, site, '/api/users')).toContain('GET /users');
  await expect(describePage(root, site, '/docs/none')).rejects.toThrow('/docs/none');
});

test('the default language, with the files that Git finds behind a link', async () => {
  const i18n = "i18n: { defaultLanguage: 'en', languages: ['en', 'ja'] }";
  const repo = await createRepo({
    'docs/[os]/index.mdx': '---\ntitle: Home\nstaticParams: [{ os: mac }, { os: linux }]\n---\n',
    'docs/[os]/index.ja.mdx': page('ホーム', '<b>'),
    'site/source.ts': source(`{ baseUrl: '/docs', ${i18n} }`),
  });
  await fs.symlink('../docs', 'content');
  const site = await loadConfig();
  // a file once, also with many pages
  expect(await listPages(repo.git.root, site)).toBe(
    '- [Home](/en/docs/linux): (docs/[os]/index.mdx)',
  );
  // mistakes in all languages
  expect(await checkPages(repo.git.root, site)).toMatch(/^docs\/\[os\]\/index\.ja\.mdx: .*<b>/);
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
  const load = async () => checkPages(repo.git.root, await loadConfig());
  await expect(load()).rejects.toThrow(message);
});

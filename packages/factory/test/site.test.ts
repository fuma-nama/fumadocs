import { expect, test } from 'vitest';
import { loadConfig } from '@/config';
import { checkPages } from '@/source';
import { config, createRepo, page, source } from './utils';

test('checks every page of all loaders and languages, each problem once', async () => {
  const i18n = "i18n: { defaultLanguage: 'en', languages: ['en', 'ja'] }";
  await createRepo({
    'site/content/[os]/index.mdx':
      '---\ntitle: Home\nstaticParams: [{ os: mac }, { os: linux }]\n---\n\n<a>\n',
    'site/content/[os]/index.ja.mdx': page('ホーム', '<b>'),
    'site/source.ts': source(`{ baseUrl: '/docs', ${i18n} }`),
    'site/api.ts': `
import { loader } from 'fumadocs-core/source';
const structuredData = () => { throw new Error('no schema'); };
const files = [
  { type: 'page', path: 'users.mdx', data: { title: 'Users', structuredData } },
  {
    type: 'page',
    path: '[id].mdx',
    absolutePath: 'api/[id].ts',
    data: { title: 'User', staticParams: [{ id: 'a' }, { id: 'b' }] },
    dataAt: ({ id }) => ({ title: 'User', structuredData: id === 'a' ? structuredData : undefined }),
  },
];
export const getSource = async () => loader({ files }, { baseUrl: '/api' });
`,
    'site/factory.config.ts': `
import { getSource } from './api';
import { source } from './source';
export default { source: [source, getSource], include: [] };
`,
  });
  const problems = (await checkPages((await loadConfig()).source!)).trim().split('\n\n').sort();
  expect(problems).toEqual([
    '/api/users: no schema',
    'api/[id].ts: no schema',
    expect.stringMatching(/index\.ja\.mdx: .*<b>/),
    expect.stringMatching(/index\.mdx: .*<a>/),
  ]);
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

test('leaves `NODE_ENV` of the commands unset', async () => {
  const repo = await createRepo({ 'site/factory.config.ts': config('') });
  const nodeEnv = process.env.NODE_ENV;
  delete process.env.NODE_ENV;
  try {
    await loadConfig();
    expect(process.env.NODE_ENV).toBeUndefined();
    await repo.write({ 'site/factory.vite.ts': "import './gone';\n" });
    await expect(loadConfig()).rejects.toThrow('gone');
    expect(process.env.NODE_ENV).toBeUndefined();
  } finally {
    process.env.NODE_ENV = nodeEnv;
  }
});

test.each([
  ['factory.config.ts', 'export const a = 1;\n', 'no default export with `include`'],
  [
    'factory.config.ts',
    'export default { include: [], upgrade: false };\n',
    'set `jobs: { upgrade: false }`',
  ],
  [
    'factory.config.ts',
    "export default { include: [], jobs: { sync: { task: { prompt: 'a' } } } };\n",
    'the job for pushes',
  ],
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
  const load = async () => checkPages((await loadConfig()).source!);
  await expect(load()).rejects.toThrow(message);
});

test('a source can be of any framework', async () => {
  const load = async () => {
    throw new Error('not closed');
  };
  const page = {
    url: '/b',
    text: 'text',
    load() {
      return this.text;
    },
  };
  const pages = [{ url: '/a', load }, page, { url: '/c' }];
  expect(await checkPages({ getPages: async () => pages })).toBe('/a: not closed\n\n');
});

import { expect, expectTypeOf, test } from 'vitest';
import { llms, loader, type LLMsWithPages, type StaticSource } from '@/source';
import { defineI18n } from '@/i18n';

const source: StaticSource = {
  files: [
    { type: 'page', path: 'index.mdx', data: { title: 'Index', description: 'hello' } },
    { type: 'page', path: 'nested/page.mdx', data: { title: 'Page', description: 'world' } },
  ],
};

const docs = loader(source, { baseUrl: '/docs' });
const renderPage = (page: (typeof docs)['$inferPage']) =>
  `# ${page.data.title}\n\n${page.data.description}`;

test('llms: index', () => {
  const output = llms(docs);

  expect(output.index()).toMatchInlineSnapshot(`
    "# Docs

    - [Index](/docs): hello
    - Nested
      - [Page](/docs/nested/page): world"
  `);
  expect(output.indexNode(docs.pageTree.children[0])).toBe('- [Index](/docs): hello');
});

test('llms: renderUrl', () => {
  const output = llms(docs, { renderUrl: (item) => `/sub${item.url}` });

  expect(output.index()).toContain('- [Index](/sub/docs): hello');
  expect(output.index()).toContain('  - [Page](/sub/docs/nested/page): world');
});

test('llms: page & full', async () => {
  const output = llms(docs, { renderPage });

  await expect(output.page(docs.getPage([])!)).resolves.toBe('# Index\n\nhello');
  await expect(output.full()).resolves.toBe('# Index\n\nhello\n\n# Page\n\nworld');
});

test('llms: page requires renderPage at runtime', async () => {
  // the type-level guard is bypassed by untyped callers
  const output = llms(docs) as LLMsWithPages<never>;

  await expect(output.full()).rejects.toThrowError('renderPage');
});

test('llms: runtime content sources', async () => {
  const output = llms(async () => docs, { renderPage });

  await expect(output.index()).resolves.toContain('[Index](/docs)');
  await expect(output.full()).resolves.toBe('# Index\n\nhello\n\n# Page\n\nworld');
});

test('loader: get page by url', () => {
  expect(docs.getPageByUrl('/docs/nested/page')?.data.title).toBe('Page');
  expect(docs.getPageByUrl('/docs/missing')).toBeUndefined();

  const i18n = defineI18n({ defaultLanguage: 'en', languages: ['en', 'cn'] });
  const localized = loader(
    {
      files: [
        { type: 'page', path: 'index.mdx', data: { title: 'Index' } },
        { type: 'page', path: 'index.cn.mdx', data: { title: '索引' } },
      ],
    },
    {
      baseUrl: '/docs',
      i18n,
    },
  );

  // without a language, every language is looked up
  expect(localized.getPageByUrl('/cn/docs')?.data.title).toBe('索引');
  expect(localized.getPageByUrl('/en/docs')?.data.title).toBe('Index');
});

const guideDocs = loader(
  {
    files: [
      { type: 'page', path: 'index.mdx', data: { title: 'Index' } },
      { type: 'page', path: 'guide/index.mdx', data: { title: 'Guide', description: 'learn' } },
      { type: 'page', path: 'guide/setup.mdx', data: { title: 'Setup' } },
      { type: 'page', path: 'guide/deep/page.mdx', data: { title: 'Deep' } },
      { type: 'page', path: 'misc/note.mdx', data: { title: 'Note' } },
      // a root folder doesn't take its index page
      { type: 'meta', path: 'api/meta.json', data: { root: true } },
      { type: 'page', path: 'api/index.mdx', data: { title: 'API' } },
      { type: 'page', path: 'api/get.mdx', data: { title: 'Get' } },
    ],
  },
  {
    baseUrl: '/docs',
  },
);
const renderTitle = (page: (typeof guideDocs)['$inferPage']) => `# ${page.data.title}`;

test('llms: full follows the page tree order', async () => {
  const output = llms(guideDocs, { renderPage: renderTitle });
  const expected = '# Index\n\n# API\n\n# Get\n\n# Guide\n\n# Setup\n\n# Deep\n\n# Note';

  await expect(output.full()).resolves.toBe(expected);
  await expect((await output.serve('/llms-full.txt'))!.text()).resolves.toBe(expected);
});

test('llms: files', async () => {
  const output = llms(guideDocs, { renderPage: renderTitle });

  // the root folder `api` is a section
  await expect(output.files()).resolves.toEqual([
    '/llms.txt',
    '/llms-full.txt',
    '/docs.md',
    '/docs/guide.md',
    '/docs/guide/setup.md',
    '/docs/guide/deep/page.md',
    '/docs/misc/note.md',
    '/docs/api.md',
    '/docs/api/get.md',
    '/docs/api/llms-full.txt',
  ]);
});

test('llms: serve', async () => {
  const output = llms(guideDocs, { renderPage: renderTitle });
  const text = async (path: string) => (await output.serve(path))!.text();

  expect(await text('/llms.txt')).toContain('[Setup](/docs/guide/setup.md)');
  expect(await text('/llms.txt')).toContain('- [Api](/docs/api/llms-full.txt)');
  expect(await text('/docs/api/llms-full.txt')).toBe('# API\n\n# Get');
  expect(await text('/docs.md')).toBe('# Index');
  // `Accept: text/markdown` on a page URL with a trailing slash
  expect(await text('/docs/guide/.md')).toBe('# Guide');

  expect((await output.serve('/docs.md'))!.headers.get('Content-Type')).toBe(
    'text/markdown; charset=utf-8',
  );
  expect((await output.serve('/llms.txt'))!.headers.get('Content-Type')).toBe(
    'text/plain; charset=utf-8',
  );
  // a middleware calls the next handler
  expect(await output.serve('/docs/missing.md')).toBeUndefined();
  expect(await output.serve('/docs/guide/llms-full.txt')).toBeUndefined();
});

test('llms: renderUrl of files', async () => {
  const output = llms(guideDocs, {
    renderPage: renderTitle,
    renderUrl: (item) => `https://example.com${item.url}`,
  });

  const text = await (await output.serve('/llms.txt'))!.text();
  expect(text).toContain('[Setup](https://example.com/docs/guide/setup.md)');
  expect(text).toContain('[Api](https://example.com/docs/api/llms-full.txt)');
  expect(output.index()).toContain('[Setup](https://example.com/docs/guide/setup)');
});

test('llms: filter', async () => {
  const output = llms(guideDocs, {
    renderPage: renderTitle,
    // a draft page
    filter: (page) => page.data.title !== 'Deep',
    section: () => true,
  });
  const text = async (path: string) => (await output.serve(path))!.text();

  expect(await text('/docs/guide/llms-full.txt')).toBe('# Guide\n\n# Setup');
  await expect(output.full()).resolves.not.toContain('# Deep');
  expect(await output.serve('/docs/guide/deep/page.md')).toBeUndefined();
  // a section without pages has no file
  expect(await output.serve('/docs/guide/deep/llms-full.txt')).toBeUndefined();
  // keeps its page link
  expect(await text('/llms.txt')).toContain('[Deep](/docs/guide/deep/page)');
});

test('llms: section', async () => {
  const output = llms(guideDocs, {
    renderPage: renderTitle,
    // folders with an index page, and the root folder served as another path, collapsed
    section: (folder) =>
      folder.root ? { asPath: '/docs/reference', collapse: true } : folder.index !== undefined,
  });
  const text = async (path: string) => (await output.serve(path))!.text();

  await expect(output.files()).resolves.toEqual(
    expect.arrayContaining([
      '/docs/guide/llms-full.txt',
      '/docs/reference/llms.txt',
      '/docs/reference/llms-full.txt',
    ]),
  );
  // only a collapsed section has its own `llms.txt`
  await expect(output.files()).resolves.not.toContain('/docs/guide/llms.txt');
  await expect(output.files()).resolves.not.toContain('/docs/misc/llms-full.txt');

  const index = await text('/llms.txt');
  expect(index).toContain('- [Guide](/docs/guide/llms-full.txt)\n  - [Guide](/docs/guide.md)');
  // a collapsed section is one line
  expect(index).toContain('- [Api](/docs/reference/llms.txt)\n- [Guide]');

  expect(await text('/docs/reference/llms.txt')).toBe(
    '# Api\n\n[All pages](/docs/reference/llms-full.txt)\n\n- [API](/docs/api.md)\n- [Get](/docs/api/get.md)',
  );
  expect(await text('/docs/reference/llms-full.txt')).toBe('# API\n\n# Get');
});

test('llms: files without root folders', async () => {
  const output = llms(
    loader(
      {
        files: [
          { type: 'page', path: 'one.mdx', data: { title: 'One' } },
          // only in the fallback page tree
          { type: 'meta', path: 'meta.json', data: { pages: ['one'] } },
          { type: 'page', path: 'api/x.mdx', data: { title: 'X' } },
        ],
      },
      {
        baseUrl: '/docs',
      },
    ),
    { renderPage: (page) => `# ${page.data.title}` },
  );

  await expect(output.files()).resolves.toEqual([
    '/llms.txt',
    '/llms-full.txt',
    '/docs/one.md',
    '/docs/api/x.md',
  ]);
});

test('llms: files of i18n & encoded URLs', async () => {
  const output = llms(
    loader(
      {
        files: [
          { type: 'page', path: 'guide/index.mdx', data: { title: 'Guide' } },
          { type: 'page', path: 'guide/start.mdx', data: { title: 'Start' } },
          { type: 'page', path: 'guide/index.cn.mdx', data: { title: '指南' } },
          { type: 'page', path: 'guide/入门.cn.mdx', data: { title: '入门' } },
          { type: 'page', path: '进阶/a.cn.mdx', data: { title: 'A' } },
          { type: 'page', path: '进阶/b.cn.mdx', data: { title: 'B' } },
        ],
      },
      {
        baseUrl: '/docs',
        i18n: defineI18n({ defaultLanguage: 'en', languages: ['en', 'cn'] }),
      },
    ),
    { renderPage: (page) => `# ${page.data.title}`, section: () => true },
  );
  const text = async (path: string) => (await output.serve(path))!.text();

  // with the fallback of an untranslated page
  expect(await text('/cn/docs/guide/llms-full.txt')).toBe('# 指南\n\n# Start\n\n# 入门');
  expect(await text('/en/docs/guide/llms-full.txt')).toBe('# Guide\n\n# Start');
  // routers may pass decoded paths
  expect(await text('/cn/docs/guide/入门.md')).toBe('# 入门');
  expect(await text('/cn/docs/guide/%E5%85%A5%E9%97%A8.md')).toBe('# 入门');
  expect(await text('/cn/docs/进阶/llms-full.txt')).toBe('# A\n\n# B');
});

test('llms: serve decoded section paths containing reserved URL characters', async () => {
  const output = llms(
    loader(
      {
        files: [
          { type: 'page', path: 'c#/faq?/index.mdx', data: { title: 'FAQ' } },
          { type: 'page', path: 'c#/faq?/setup.mdx', data: { title: 'Setup' } },
        ],
      },
      { baseUrl: '/docs' },
    ),
    {
      renderPage: (page) => `# ${page.data.title}`,
      section: (folder) => (folder.index ? { collapse: true } : false),
    },
  );
  const text = async (path: string) => (await output.serve(path))?.text();

  await expect(output.files()).resolves.toContain('/docs/c%23/faq%3F/llms-full.txt');
  expect(await text('/docs/c%23/faq%3F/llms-full.txt')).toBe('# FAQ\n\n# Setup');
  expect(await text('/docs/c#/faq?/llms-full.txt')).toBe('# FAQ\n\n# Setup');
  expect(await text('/docs/c#/faq?/llms.txt')).toContain(
    '[All pages](/docs/c%23/faq%3F/llms-full.txt)',
  );
});

test('llms: languages without the locale in URLs', async () => {
  const output = llms(
    loader(
      {
        files: [
          { type: 'page', path: 'guide/a.mdx', data: { title: 'A' } },
          { type: 'page', path: 'guide/b.mdx', data: { title: 'B' } },
          { type: 'page', path: 'guide/a.cn.mdx', data: { title: '甲' } },
          { type: 'page', path: 'guide/b.cn.mdx', data: { title: '乙' } },
        ],
      },
      {
        baseUrl: '/docs',
        i18n: defineI18n({ defaultLanguage: 'en', languages: ['en', 'cn'], hideLocale: 'always' }),
      },
    ),
    { renderPage: (page) => `# ${page.data.title}`, section: () => true },
  );
  const text = async (path: string, lang: string) => (await output.serve(path, lang))!.text();

  await expect(output.files('cn')).resolves.toContain('/docs/guide/llms-full.txt');
  expect(await text('/docs/guide/llms-full.txt', 'cn')).toBe('# 甲\n\n# 乙');
  expect(await text('/docs/guide/a.md', 'cn')).toBe('# 甲');
  expect(await text('/docs/guide/a.md', 'en')).toBe('# A');
  expect(await text('/llms.txt', 'cn')).not.toContain('[A]');
  // both languages share the same URLs, but keep their own positions in the full file
  expect(await (await output.serve('/llms-full.txt'))!.text()).toBe('# A\n\n# B\n\n# 甲\n\n# 乙');
});

test('llms: types', () => {
  const output = llms(guideDocs, {
    renderPage: renderTitle,
    filter: (page) => {
      expectTypeOf(page).toEqualTypeOf<(typeof guideDocs)['$inferPage']>();
      return true;
    },
  });

  expectTypeOf(output.files).returns.resolves.toEqualTypeOf<string[]>();
  expectTypeOf(output.serve).returns.resolves.toEqualTypeOf<Response | undefined>();
  // without `renderPage`, there are no files
  expectTypeOf(llms(guideDocs)).not.toHaveProperty('serve');
});

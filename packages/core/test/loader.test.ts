import { expect, test } from 'vitest';
import {
  createGetUrl,
  getSlugs,
  getFolderParams,
  getStaticParams,
  loader,
  LoaderOptions,
  StaticSource,
  type VirtualFile,
} from '@/source';
import { createElement, type ReactElement } from 'react';
import { removeUndefined } from '@/utils/remove-undefined';
import { lucideIconsPlugin } from '@/source/plugins/lucide-icons';
import { slugsFromData } from '@/source/plugins/slugs';
import { deserializePageTree } from '@/source/client';

test('get slugs', () => {
  expect(getSlugs('index.mdx')).toStrictEqual([]);
  expect(getSlugs('page.mdx')).toStrictEqual(['page']);

  expect(getSlugs('nested/index.mdx')).toStrictEqual(['nested']);
  expect(getSlugs('nested/page.mdx')).toStrictEqual(['nested', 'page']);
});

test('get slugs: folder groups', () => {
  expect(getSlugs('(nested)/index.mdx')).toStrictEqual([]);
  expect(getSlugs('folder/(nested)/page.mdx')).toStrictEqual(['folder', 'page']);

  expect(() => getSlugs('nested/(page).mdx')).toThrowError();
});

test('Get URL: Empty', () => {
  const getUrl = createGetUrl('');
  expect(getUrl(['docs', 'hello'])).toBe('/docs/hello');
  expect(getUrl([''])).toBe('/');
  expect(getUrl([])).toBe('/');
});

test('Get URL: Base', () => {
  const getUrl = createGetUrl('/docs');
  expect(getUrl(['docs', 'hello'])).toBe('/docs/docs/hello');
  expect(getUrl([''])).toBe('/docs');
});

const pageTreeTests: {
  title: string;
  output: string;
  source: StaticSource;
  loader?: Pick<Partial<LoaderOptions>, 'i18n' | 'pageTree'>;
}[] = [
  {
    title: 'Basic',
    source: (await import('./fixtures/page-trees/basic')).source,
    output: './fixtures/page-trees/basic.tree.json',
  },
  {
    title: 'Basic: no meta.json',
    source: (await import('./fixtures/page-trees/basic')).noMeta,
    output: './fixtures/page-trees/basic-no-meta.tree.json',
  },
  {
    title: 'Rest',
    source: (await import('./fixtures/page-trees/rest')).source,
    output: './fixtures/page-trees/rest.tree.json',
  },
  {
    title: 'Rest: sort by name',
    source: (await import('./fixtures/page-trees/rest')).source,
    output: './fixtures/page-trees/rest-by-name.tree.json',
    loader: {
      pageTree: {
        sort: { by: 'name' },
      },
    },
  },
  {
    title: 'Rest: priority',
    source: (await import('./fixtures/page-trees/rest')).withPriority,
    output: './fixtures/page-trees/rest-priority.tree.json',
  },
  {
    title: 'Nested Directory',
    source: (await import('./fixtures/page-trees/nested')).source,
    output: './fixtures/page-trees/nested.tree.json',
  },
  {
    title: 'Internationalized Routing',
    source: (await import('./fixtures/page-trees/i18n')).source,
    output: './fixtures/page-trees/i18n.tree.json',
    loader: {
      i18n: {
        languages: ['cn', 'en'],
        defaultLanguage: 'en',
      },
    },
  },
  {
    title: 'Internationalized Routing: No Prefix',
    source: (await import('./fixtures/page-trees/i18n')).source,
    output: './fixtures/page-trees/i18n-no-prefix.tree.json',
    loader: {
      i18n: {
        languages: ['cn', 'en'],
        defaultLanguage: 'en',
        hideLocale: 'default-locale',
      },
    },
  },
  {
    title: 'Internationalized Routing: No Fallback',
    source: (await import('./fixtures/page-trees/i18n')).source,
    output: './fixtures/page-trees/i18n-no-fallback.tree.json',
    loader: {
      i18n: {
        languages: ['cn', 'en'],
        defaultLanguage: 'en',
        fallbackLanguage: null,
      },
    },
  },
  {
    title: 'Internationalized Routing: dir',
    source: (await import('./fixtures/page-trees/i18n-dir')).source,
    output: './fixtures/page-trees/i18n-dir.test.json',
    loader: {
      i18n: {
        parser: 'dir',
        languages: ['cn', 'en'],
        defaultLanguage: 'en',
      },
    },
  },
  {
    title: 'Circular Reference',
    source: (await import('./fixtures/page-trees/circular')).source,
    output: './fixtures/page-trees/circular.test.json',
  },
  {
    title: 'Root Type',
    source: (await import('./fixtures/page-trees/root-type')).source,
    output: './fixtures/page-trees/root-type.tree.json',
  },
];

for (const pageTreeTest of pageTreeTests) {
  test(`Page Tree: ${pageTreeTest.title}`, async () => {
    const source = loader(pageTreeTest.source, {
      baseUrl: '/',
      ...pageTreeTest.loader,
      pageTree: {
        noRef: true,
        ...(pageTreeTest.loader?.pageTree as object),
      },
    });

    await expect(JSON.stringify(source.pageTree, null, 2)).toMatchFileSnapshot(pageTreeTest.output);
  });
}

test('Loader: object form', () => {
  const source = {
    files: [{ type: 'page' as const, path: 'guide.mdx', data: { title: 'Guide' } }],
  };
  const result = loader({ source, baseUrl: '/docs' });

  expect(result.getPage(['guide'])?.url).toBe('/docs/guide');
  expect(result.getPage(['guide'])?.data.title).toBe('Guide');
});

test('Loader: base slugs', () => {
  let pluginSlugs: string[] | undefined;
  const result = loader(
    {
      files: [
        { type: 'page', path: 'index.mdx', data: { title: 'Index' } },
        {
          type: 'page',
          path: 'guide.mdx',
          slugs: ['custom-guide'],
          data: { title: 'Guide' },
        },
      ],
    },
    {
      baseUrl: '/docs',
      baseSlugs: ['framework'],
      plugins: [
        {
          enforce: 'post',
          transformStorage({ storage }) {
            const page = storage.read('guide.mdx');
            if (page?.format === 'page') pluginSlugs = page.slugs;
          },
        },
      ],
      pageTree: {
        noRef: true,
      },
    },
  );

  expect(result.getPages().map((page) => page.slugs)).toEqual([
    ['framework'],
    ['framework', 'custom-guide'],
  ]);
  expect(pluginSlugs).toEqual(['framework', 'custom-guide']);
  expect(result.getPage(['framework'])?.url).toBe('/docs/framework');
  expect(result.getPage(['framework', 'custom-guide'])?.url).toBe('/docs/framework/custom-guide');
  expect(result.getPage(['custom-guide'])).toBeUndefined();
  expect(result.generateParams()).toEqual([
    { slug: ['framework'] },
    { slug: ['framework', 'custom-guide'] },
  ]);
  expect(result.pageTree.children.map((node) => ('url' in node ? node.url : undefined))).toEqual([
    '/docs/framework',
    '/docs/framework/custom-guide',
  ]);
});

test('Loader: base slugs with shared i18n pages', () => {
  const result = loader(
    {
      files: [{ type: 'page', path: 'shared.$.mdx', data: { title: 'Shared' } }],
    },
    {
      baseUrl: '/docs',
      baseSlugs: ['framework'],
      i18n: {
        languages: ['en', 'cn'],
        defaultLanguage: 'en',
      },
    },
  );

  expect(result.getPage(['framework', 'shared'], 'en')?.slugs).toEqual(['framework', 'shared']);
  expect(result.getPage(['framework', 'shared'], 'cn')?.slugs).toEqual(['framework', 'shared']);
});

test('Loader: custom slugs with `next`', () => {
  const result = loader(
    {
      files: [
        { type: 'page', path: 'test.mdx', data: { title: 'Test' } },
        { type: 'page', path: 'nested/page.mdx', data: { title: 'Nested' } },
      ],
    },
    {
      baseUrl: '/',
      slugs(file, next) {
        if (file.path === 'test.mdx') return next();
        return ['prefix', ...next()];
      },
    },
  );

  expect(result.getPage(['test'])).toBeDefined();
  expect(result.getPage(['prefix', 'nested', 'page'])).toBeDefined();
});

test('Loader: custom slugs conflict resolution', () => {
  const result = loader(
    {
      files: [
        { type: 'page', path: 'dir.mdx', data: { title: 'Dir' } },
        { type: 'page', path: 'dir/index.mdx', data: { title: 'Dir Index' } },
      ],
    },
    {
      baseUrl: '/',
      slugs(_file, next) {
        return next();
      },
    },
  );

  expect(result.getPage(['dir'])?.data.title).toBe('Dir');
  expect(result.getPage(['dir', 'index'])?.data.title).toBe('Dir Index');
});

test('Loader: custom slugs conflict resolution between index files', () => {
  const result = loader(
    {
      files: [
        { type: 'page', path: 'a/index.mdx', data: { title: 'A' } },
        { type: 'page', path: 'b/index.mdx', data: { title: 'B' } },
      ],
    },
    {
      baseUrl: '/',
      slugs() {
        return ['same'];
      },
    },
  );

  expect(result.getPage(['same'])).toBeDefined();
  expect(result.getPage(['same', 'index'])).toBeDefined();
});

test('Loader: duplicated slugs name both files', () => {
  expect(() =>
    loader(
      {
        files: [
          { type: 'page', path: 'a.mdx', data: { title: 'A' } },
          { type: 'page', path: 'b.mdx', data: { title: 'B' } },
        ],
      },
      {
        baseUrl: '/',
        slugs: () => ['same'],
      },
    ).getPages(),
  ).toThrow('Duplicated slugs "same" of a.mdx and b.mdx');
});

test('Loader: resolve encoded relative file paths', () => {
  const result = loader(
    {
      files: [
        { type: 'page', path: 'guide/current.md', data: { title: 'Current' } },
        { type: 'page', path: 'guide/hello world.md', data: { title: 'Hello' } },
        { type: 'page', path: 'guide/C#/why?.md', data: { title: 'Reserved' } },
        { type: 'page', path: 'guide/C%23/why?.md', data: { title: 'Literal percent' } },
      ],
    },
    {
      baseUrl: '/docs',
    },
  );
  const current = result.getPage(['guide', 'current']);
  if (!current) throw new Error('expected current page');

  expect(result.resolveHref('./hello%20world.md', current)).toBe('/docs/guide/hello%20world');
  expect(result.resolveHref('./hello%20world.md?lang=tr%20TR#usage', current)).toBe(
    '/docs/guide/hello%20world?lang=tr%20TR#usage',
  );
  expect(result.getPageByHref('/docs/guide/hello%20world?tab=examples#usage')?.hash).toBe('usage');
  expect(result.getPageByHref('/docs/guide/hello%20world#c#-basics')?.hash).toBe('c#-basics');
  expect(result.resolveHref('./C%23/why%3F.md?tab=examples#usage', current)).toBe(
    '/docs/guide/C%23/why%3F?tab=examples#usage',
  );
  expect(result.resolveHref('./C%2523/why%3f.md', current)).toBe('/docs/guide/C%2523/why%3F');
});

test('Loader: get pages by encoded or decoded slugs', () => {
  const result = loader(
    {
      files: [
        { type: 'page', path: 'guide/hello world.md', data: { title: 'Hello' } },
        { type: 'page', path: '中文.md', data: { title: 'Chinese' } },
        { type: 'page', path: '100%.md', data: { title: 'Percent' } },
        { type: 'page', path: 'c#/why?.md', data: { title: 'Reserved' } },
        { type: 'page', path: 'custom.md', data: { title: 'Custom', slug: 'custom/a b' } },
      ],
    },
    {
      baseUrl: '/docs',
      slugs: slugsFromData(),
    },
  );

  expect(result.getPage(['guide', 'hello%20world'])?.data.title).toBe('Hello');
  expect(result.getPage(['guide', 'hello world'])?.data.title).toBe('Hello');
  expect(result.getPage(['%E4%B8%AD%E6%96%87'])?.data.title).toBe('Chinese');
  expect(result.getPage(['中文'])?.data.title).toBe('Chinese');
  expect(result.getPage(['100%25'])?.data.title).toBe('Percent');
  expect(result.getPage(['100%'])?.data.title).toBe('Percent');
  expect(result.getPage(['c%23', 'why%3F'])?.url).toBe('/docs/c%23/why%3F');
  expect(result.getPage(['c#', 'why?'])?.data.title).toBe('Reserved');
  expect(result.getPage(['custom', 'a b'])?.data.title).toBe('Custom');
  expect(result.getPage(['custom', 'a%20b'])?.data.title).toBe('Custom');
  expect(result.getPage(['missing%'])).toBeUndefined();
});

test('Loader: get pages by encoded or decoded URLs', () => {
  const page = (path: string, slugs?: string[]) =>
    ({ type: 'page', path, slugs, data: { title: path } }) as const;
  const source = loader({
    baseUrl: '/docs',
    // a source can give its slugs decoded
    source: { files: [page('你好.mdx'), page('raw.mdx', ['日本'])] },
  });

  for (const name of ['你好', '日本']) {
    const expected = source.getPage([name]);
    expect(expected).toBeDefined();
    expect(source.getPageByUrl(`/docs/${name}`)).toBe(expected);
    expect(source.getPageByUrl(`/docs/${encodeURI(name)}`)).toBe(expected);
  }
  expect(source.getPageByUrl('/docs/%E0')).toBeUndefined();
});

test('Nested Directories', async () => {
  const result = loader((await import('./fixtures/page-trees/nested')).source, {
    baseUrl: '/',
    icon: (v) => v as unknown as ReactElement,
  });

  expect(result.getPages().map((page) => page.slugs.join('/'))).toMatchInlineSnapshot(`
      [
        "test",
        "hidden",
        "hello/index",
        "nested/test",
        "hello",
      ]
    `);
  // page in folder
  expect(result.getPage(['nested', 'test'])).toBeDefined();

  // page in folder group
  expect(result.getPage(['hello'])).toBeDefined();
});

test('Internationalized Routing', async () => {
  const result = loader((await import('./fixtures/page-trees/i18n')).source, {
    baseUrl: '/',
    i18n: {
      languages: ['cn', 'en'],
      defaultLanguage: 'en',
    },
  });

  await expect(removeUndefined(result.getLanguages(), true)).toMatchFileSnapshot(
    './fixtures/page-trees/i18n.entries.json',
  );
});

test('Internationalized Routing: Hide Prefix', async () => {
  const result = loader((await import('./fixtures/page-trees/i18n')).source, {
    baseUrl: '/',
    i18n: {
      languages: ['cn', 'en'],
      defaultLanguage: 'en',
      hideLocale: 'default-locale',
    },
  });
  expect(result.getPages().length).toBe(4);
  expect(result.getPage(['test'])?.url).toBe('/test');
  expect(result.getPage(['test'], 'cn')?.url).toBe('/cn/test');
});

test('Internationalized Routing: locale-only pages do not leak into other locales', () => {
  const result = loader(
    {
      files: [
        { type: 'page', path: 'shared.mdx', data: { title: 'Shared' } },
        { type: 'page', path: 'extra.fr.mdx', data: { title: 'Extra FR' } },
        { type: 'page', path: 'extra.cn.mdx', data: { title: 'Extra CN' } },
      ],
    },
    {
      baseUrl: '/',
      i18n: {
        languages: ['en', 'fr', 'cn'],
        defaultLanguage: 'en',
      },
    },
  );

  const names = (locale: string) =>
    result
      .getPageTree(locale)
      .children.map((node) => node.name)
      .sort();
  expect(names('en')).toStrictEqual(['Shared']);
  expect(names('fr')).toStrictEqual(['Extra FR', 'Shared']);
  expect(names('cn')).toStrictEqual(['Extra CN', 'Shared']);
});

test('Internationalized Routing: locale of virtual files', () => {
  const result = loader(
    {
      files: [
        { type: 'meta', path: 'api/meta.json', data: { title: 'API' }, locale: '$' },
        { type: 'page', path: 'api/get.mdx', data: { title: 'Get' }, locale: '$' },
        { type: 'page', path: 'api/extra.mdx', data: { title: 'Extra' }, locale: 'cn' },
      ],
    },
    {
      baseUrl: '/',
      i18n: {
        languages: ['en', 'cn'],
        defaultLanguage: 'en',
        fallbackLanguage: null,
        parser: 'dir',
      },
    },
  );

  const urls = (locale: string) =>
    result
      .getPages(locale)
      .map((page) => page.url)
      .sort();
  expect(urls('en')).toStrictEqual(['/en/api/get']);
  expect(urls('cn')).toStrictEqual(['/cn/api/extra', '/cn/api/get']);
  expect(result.getPageTree('cn').children[0].name).toBe('API');
});

test('Internationalized Routing: `dir` parser with `baseDir`', () => {
  const result = loader(
    {
      docs: {
        baseDir: 'docs',
        files: [
          { type: 'meta', path: 'cn/meta.json', data: { title: 'Docs CN' } },
          { type: 'page', path: 'en/index.mdx', data: { title: 'Home' } },
          { type: 'page', path: 'cn/index.mdx', data: { title: 'Home CN' } },
          { type: 'page', path: 'cn/guide/extra.mdx', data: { title: 'Extra' } },
        ],
      },
      // a base directory, or a folder below the root, named like a language is a folder of the content
      api: {
        baseDir: 'cn',
        files: [{ type: 'page', path: 'api/cn/reference.mdx', data: { title: 'Reference' } }],
      },
    },
    {
      baseUrl: '/',
      i18n: {
        languages: ['en', 'cn'],
        defaultLanguage: 'en',
        fallbackLanguage: null,
        parser: 'dir',
      },
    },
  );

  const urls = (locale: string) =>
    result
      .getPages(locale)
      .map((page) => page.url)
      .sort();
  expect(urls('en')).toStrictEqual(['/en/cn/api/cn/reference', '/en/docs']);
  expect(urls('cn')).toStrictEqual(['/cn/docs', '/cn/docs/guide/extra']);
  expect(result.getPage(['docs'], 'cn')?.path).toBe('docs/cn/index.mdx');
  expect(result.getPageTree('cn').children[0].name).toBe('Docs CN');
});

test('Internationalized Routing: `none` parser', () => {
  const result = loader(
    {
      files: [{ type: 'page', path: 'page.cn.mdx', data: { title: 'Page' } }],
    },
    {
      baseUrl: '/',
      i18n: {
        languages: ['en', 'cn'],
        defaultLanguage: 'en',
        parser: 'none',
      },
    },
  );

  expect(result.getPage(['page.cn'], 'en')?.locale).toBe('en');
  expect(result.getPage(['page'], 'cn')).toBeUndefined();
});

test('Loader: Allow duplicate pages when explicitly referenced twice', () => {
  const result = loader(
    {
      files: [
        {
          type: 'meta',
          path: 'meta.json',
          data: {
            pages: ['page1', 'page1', 'page2'],
          },
        },
        {
          type: 'page',
          path: 'page1.mdx',
          data: {
            title: 'Page 1',
          },
        },
        {
          type: 'page',
          path: 'page2.mdx',
          data: {
            title: 'Page 2',
          },
        },
      ],
    },
    {
      baseUrl: '/',
      pageTree: {
        noRef: true,
      },
    },
  );

  const treeChildren = result.pageTree.children;
  expect(treeChildren.length).toBe(3);
  expect(treeChildren[0].$id).toBe('page1.mdx');
  expect(treeChildren[1].$id).toBe('page1.mdx');
  expect(treeChildren[2].$id).toBe('page2.mdx');
});

test('Loader: No duplicate pages when referencing subfolder items and folder', () => {
  const result = loader(
    {
      files: [
        {
          type: 'meta',
          path: 'meta.json',
          data: {
            pages: [
              'index',
              'subfolder/page1', // Reference specific page in subfolder
              'subfolder/page2', // Reference another specific page
              'other-page',
              'subfolder', // Reference the entire folder
            ],
          },
        },
        {
          type: 'page',
          path: 'index.mdx',
          data: {
            title: 'Home',
          },
        },
        {
          type: 'page',
          path: 'other-page.mdx',
          data: {
            title: 'Other Page',
          },
        },
        {
          type: 'page',
          path: 'subfolder/page1.mdx',
          data: {
            title: 'Subfolder Page 1',
          },
        },
        {
          type: 'page',
          path: 'subfolder/page2.mdx',
          data: {
            title: 'Subfolder Page 2',
          },
        },
        {
          type: 'page',
          path: 'subfolder/page3.mdx',
          data: {
            title: 'Subfolder Page 3',
          },
        },
      ],
    },
    {
      baseUrl: '/',
      pageTree: {
        noRef: true,
      },
    },
  );

  // Check that pages are not duplicated
  const pages = result.getPages();
  const pagePaths = pages.map((page) => page.slugs.join('/'));

  // Should have exactly 5 pages total
  expect(pages.length).toBe(5);

  // Check that each page appears only once
  const uniquePaths = new Set(pagePaths);
  expect(uniquePaths.size).toBe(pagePaths.length);

  // Verify all pages are present
  expect(pagePaths.sort()).toEqual([
    '', // index
    'other-page',
    'subfolder/page1',
    'subfolder/page2',
    'subfolder/page3',
  ]);

  // Check the page tree structure
  expect(result.pageTree, 'Page Tree').toMatchInlineSnapshot(`
    {
      "$id": "root",
      "children": [
        {
          "$id": "index.mdx",
          "name": "Home",
          "type": "page",
          "url": "/",
        },
        {
          "$id": "subfolder/page1.mdx",
          "name": "Subfolder Page 1",
          "type": "page",
          "url": "/subfolder/page1",
        },
        {
          "$id": "subfolder/page2.mdx",
          "name": "Subfolder Page 2",
          "type": "page",
          "url": "/subfolder/page2",
        },
        {
          "$id": "other-page.mdx",
          "name": "Other Page",
          "type": "page",
          "url": "/other-page",
        },
        {
          "$id": "subfolder",
          "children": [
            {
              "$id": "subfolder/page3.mdx",
              "name": "Subfolder Page 3",
              "type": "page",
              "url": "/subfolder/page3",
            },
          ],
          "name": "Subfolder",
          "type": "folder",
        },
      ],
      "name": "Docs",
      "type": "root",
    }
  `);
});

test('Loader: No duplicate pages when a folder takes a listed page as index', () => {
  const result = loader(
    {
      files: [
        { type: 'meta', path: 'meta.json', data: { pages: ['guide/intro', 'guide'] } },
        { type: 'meta', path: 'guide/meta.json', data: { pagesIndex: 'intro' } },
        { type: 'page', path: 'guide/intro.mdx', data: { title: 'Intro' } },
        { type: 'page', path: 'guide/setup.mdx', data: { title: 'Setup' } },
      ],
    },
    {
      baseUrl: '/',
      pageTree: {
        noRef: true,
      },
    },
  );

  expect(result.pageTree).toMatchInlineSnapshot(`
    {
      "$id": "root",
      "children": [
        {
          "$id": "guide",
          "children": [
            {
              "$id": "guide/setup.mdx",
              "name": "Setup",
              "type": "page",
              "url": "/guide/setup",
            },
          ],
          "index": {
            "$id": "guide/intro.mdx",
            "name": "Intro",
            "type": "page",
            "url": "/guide/intro",
          },
          "name": "Intro",
          "type": "folder",
        },
      ],
      "name": "Docs",
      "type": "root",
    }
  `);
});

test('Loader: a folder without meta file holding only its index page is a page', () => {
  const result = loader(
    {
      files: [
        {
          type: 'meta',
          path: 'meta.json',
          data: { pages: ['changelog/index', '...guide', '...'] },
        },
        { type: 'page', path: 'intro.mdx', data: { title: 'Intro' } },
        { type: 'page', path: 'guide/index.mdx', data: { title: 'Guide' } },
        // listed by the parent, leaving the folder empty
        { type: 'page', path: 'changelog/index.mdx', data: { title: 'Changelog' } },
        // a meta file keeps the folder
        { type: 'meta', path: 'api/meta.json', data: { title: 'API' } },
        { type: 'page', path: 'api/index.mdx', data: { title: 'API' } },
      ],
    },
    {
      baseUrl: '/',
    },
  );

  expect(result.pageTree.children).toMatchObject([
    { type: 'page', url: '/changelog' },
    { type: 'page', url: '/guide' },
    { type: 'page', url: '/intro' },
    { type: 'folder', index: { url: '/api' } },
  ]);
});

test('Internationalized Routing: fallback page tree keeps the locale', () => {
  const result = loader(
    {
      files: [
        { type: 'meta', path: 'meta.json', data: { pages: ['index'] } },
        { type: 'page', path: 'index.mdx', data: { title: 'Home' } },
        { type: 'page', path: 'hidden.mdx', data: { title: 'Hidden' } },
      ],
    },
    {
      baseUrl: '/docs',
      i18n: {
        languages: ['en', 'cn'],
        defaultLanguage: 'en',
      },
    },
  );

  expect(result.getPageTree('cn').fallback?.children).toMatchObject([
    { $id: 'fallback:cn:hidden.mdx', url: '/cn/docs/hidden' },
  ]);
});

test('Loader: Serialize data', async () => {
  const result = loader(
    {
      files: [
        {
          type: 'page',
          path: 'test.mdx',
          data: {
            icon: 'Rocket',
            title: 'Hello <Foo>',
          },
        },
        {
          type: 'meta',
          path: 'hello/meta.json',
          data: {
            title: 'Hello Folder',
            pages: ['---[Timer]Hello World---', 'index'],
          },
        },
        {
          type: 'page',
          path: 'hello/index.mdx',
          data: {
            title: 'Hello',
          },
        },
      ],
    },
    {
      baseUrl: '/',
      pageTree: {
        noRef: true,
      },
      plugins: [lucideIconsPlugin()],
    },
  );

  const prev = JSON.stringify(result.pageTree);

  const { data, ...rest } = await result.serializePageTree(result.pageTree);
  expect({ ...rest, data: JSON.parse(data) }).toMatchInlineSnapshot(`
    {
      "$fumadocs_loader": "page-tree",
      "data": {
        "$id": "root",
        "children": [
          {
            "$id": "test.mdx",
            "icon": "<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-rocket" aria-hidden="true"><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"></path><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09"></path><path d="M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z"></path><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05"></path></svg>",
            "name": "Hello &lt;Foo&gt;",
            "type": "page",
            "url": "/test",
          },
          {
            "$id": "hello",
            "children": [
              {
                "$id": "_0",
                "icon": "<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-timer" aria-hidden="true"><line x1="10" x2="14" y1="2" y2="2"></line><line x1="12" x2="15" y1="14" y2="11"></line><circle cx="12" cy="14" r="8"></circle></svg>",
                "name": "Hello World",
                "type": "separator",
              },
              {
                "$id": "hello/index.mdx",
                "name": "Hello",
                "type": "page",
                "url": "/hello",
              },
            ],
            "name": "Hello Folder",
            "type": "folder",
          },
        ],
        "name": "Docs",
        "type": "root",
      },
    }
  `);

  expect(JSON.stringify(result.pageTree), 'page tree unchanged').toBe(prev);

  const serialized = await result.serializePageTree(result.pageTree);
  const json = JSON.stringify(serialized);
  expect(typeof deserializePageTree(serialized).children[0].name).toBe('object');
  expect(JSON.stringify(serialized), 'serialized tree unchanged').toBe(json);

  const described = deserializePageTree(
    await result.serializePageTree({
      ...result.pageTree,
      description: createElement('em', null, 'Details'),
    }),
  );
  expect(described.description).toMatchObject({
    props: { dangerouslySetInnerHTML: { __html: '<em>Details</em>' } },
  });
});

test('Loader: configureStatic is called with the loader output', () => {
  let received: { loader: unknown; source?: string } | undefined;
  const result = loader(
    {
      files: [{ type: 'page', path: 'index.mdx', data: { title: 'Home' } }],
      configureStatic(opts) {
        received = opts;
      },
    },
    {
      baseUrl: '/',
    },
  );

  expect(received?.loader).toBe(result);
  expect(received?.source).toBeUndefined();
  expect(result.getPage([])?.data.title).toBe('Home');
});

test('Loader: configureStatic receives the source name for named sources', () => {
  const received: string[] = [];
  const result = loader(
    {
      docs: {
        files: [{ type: 'page', path: 'guide.mdx', data: { title: 'Guide' } }],
        configureStatic(opts) {
          received.push(`docs:${opts.source}`);
        },
      },
      blog: {
        files: [{ type: 'page', path: 'hello.mdx', data: { title: 'Hello' } }],
        configureStatic(opts) {
          received.push(`blog:${opts.source}`);
        },
      },
    },
    {
      baseUrl: '/',
    },
  );

  expect(received).toEqual(['docs:docs', 'blog:blog']);
  expect(result.getPage(['guide'])?.type).toBe('docs');
  expect(result.getPage(['hello'])?.type).toBe('blog');
});

test('Loader: a page for each params of a dynamic file', () => {
  const result = loader(
    {
      files: [
        {
          type: 'meta',
          path: '[framework]/meta.json',
          data: {
            title: 'Framework',
            root: true,
            staticParams: [{ framework: 'waku' }, { framework: 'astro' }],
          },
          dataAt: (params) => ({ title: `Framework ${params.framework}`, root: true }),
        },
        { type: 'meta', path: '[framework]/meta.cn.json', data: { title: 'Framework CN' } },
        {
          type: 'page',
          path: '[framework]/deploy.mdx',
          data: { title: 'Deploy' },
          dataAt: (params) => ({ title: `Deploy on ${params.framework}` }),
        },
        {
          type: 'page',
          path: '[framework]/deploy.cn.mdx',
          data: { title: 'Deploy CN', staticParams: [{ framework: 'waku' }] },
        },
        // a file at a static path wins
        { type: 'page', path: 'astro/index.mdx', data: { title: 'Astro' } },
        { type: 'page', path: '[framework]/index.mdx', data: { title: 'Home' } },
        // nothing lists its values
        { type: 'page', path: '[literal]/page.mdx', data: { title: 'Literal' } },
      ],
    },
    {
      baseUrl: '/docs',
      i18n: { languages: ['en', 'cn'], defaultLanguage: 'en' },
    },
  );

  expect(result.getPages('en').map((page) => page.url)).toEqual([
    '/en/docs/astro',
    '/en/docs/waku/deploy',
    '/en/docs/astro/deploy',
    '/en/docs/waku',
    '/en/docs/%5Bliteral%5D/page',
  ]);
  const deploy = result.getPage(['astro', 'deploy'], 'en')!;
  expect(deploy.params).toEqual({ framework: 'astro' });
  expect(deploy.data.title).toBe('Deploy on astro');
  expect(result.getPage(['astro'], 'en')?.data.title).toBe('Astro');
  expect(result.getPage(['waku', 'deploy'], 'cn')?.data.title).toBe('Deploy CN');
  // the pages of the fallback language
  expect(result.getPage(['astro', 'deploy'], 'cn')?.data.title).toBe('Deploy on astro');
  expect(result.resolveHref('./deploy.mdx', result.getPage(['waku'], 'en')!)).toBe(
    '/en/docs/waku/deploy',
  );

  // the meta files of a dynamic folder are made at the params of its pages
  const roots = (locale: string) =>
    result.getPageTree(locale).children.map((node) => node.type === 'folder' && node.name);
  expect(roots('en')).toEqual(['[literal]', 'Framework astro', 'Framework waku']);
  expect(roots('cn')).toContain('Framework CN');
});

test('Loader: a meta file of a dynamic folder is made at the params of its pages', () => {
  const result = loader(
    {
      files: [
        {
          type: 'meta',
          path: '[framework]/meta.json',
          data: { title: 'EN', staticParams: [{ framework: 'waku' }, { framework: 'astro' }] },
        },
        {
          type: 'meta',
          path: '[framework]/meta.cn.json',
          data: { title: 'CN', staticParams: [{ framework: 'waku' }, { framework: 'vue' }] },
        },
        // its own list replaces its folder's, no page for `astro`
        {
          type: 'page',
          path: '[framework]/deploy.mdx',
          data: { title: 'Deploy', staticParams: [{ framework: 'waku' }] },
        },
        { type: 'page', path: '[framework]/deploy.cn.mdx', data: { title: 'Deploy CN' } },
        // its folder lists nothing
        { type: 'meta', path: '[pm]/meta.json', data: { title: 'PM' } },
        {
          type: 'page',
          path: '[pm]/install.mdx',
          data: { title: 'Install', staticParams: [{ pm: 'npm' }] },
        },
      ],
    },
    {
      baseUrl: '/docs',
      i18n: { languages: ['en', 'cn'], defaultLanguage: 'en' },
    },
  );
  const tree = (locale: string) =>
    result.getPageTree(locale).children.map((node) => node.type === 'folder' && node.name);

  // no page for `astro`, `vue` has only Chinese pages: like a static folder, its meta file applies in English too
  expect(tree('en')).toEqual(['PM', 'EN', 'EN']);
  expect(tree('cn')).toEqual(['PM', 'CN', 'CN']);
});

test('Loader: a dynamic folder takes its meta files like a static folder', () => {
  const cases: [
    files: VirtualFile[],
    fallbackLanguage: null | undefined,
    en: string,
    cn: string,
  ][] = [
    // `meta.json` doesn't apply to Chinese without a fallback
    [
      [
        { type: 'meta', path: 'meta.json', data: { title: 'EN' } },
        { type: 'page', path: 'a.mdx', data: { title: 'A' } },
        { type: 'page', path: 'a.cn.mdx', data: { title: 'A' } },
      ],
      null,
      'EN',
      'Guide',
    ],
    // shared pages take the meta file of each language
    [
      [
        { type: 'meta', path: 'meta.$.json', data: { title: 'Shared' } },
        { type: 'meta', path: 'meta.cn.json', data: { title: 'CN' } },
        { type: 'page', path: 'a.$.mdx', data: { title: 'A' } },
      ],
      undefined,
      'Shared',
      'CN',
    ],
    // a folder of fallback pages
    [
      [
        { type: 'meta', path: 'meta.json', data: { title: 'EN' } },
        { type: 'meta', path: 'meta.cn.json', data: { title: 'CN' } },
        { type: 'page', path: 'a.mdx', data: { title: 'A' } },
      ],
      undefined,
      'EN',
      'CN',
    ],
  ];

  for (const [files, fallbackLanguage, en, cn] of cases)
    for (const folder of ['guide', '[folder]']) {
      const result = loader(
        {
          files: [
            { type: 'meta', path: 'meta.json', data: { staticParams: [{ folder: 'guide' }] } },
            ...files.map((file) => ({ ...file, path: `${folder}/${file.path}` })),
          ],
        },
        {
          baseUrl: '/',
          i18n: { languages: ['en', 'cn'], defaultLanguage: 'en', fallbackLanguage },
        },
      );
      const name = (locale: string) => result.getPageTree(locale).children[0]?.name;
      expect([name('en'), name('cn')]).toEqual([en, cn]);
    }
});

test('Loader: a file of the language comes first, then a shared file, then a static file', () => {
  const astro = [{ framework: 'astro' }];
  const cases: { files: VirtualFile[]; en?: string; cn?: string }[] = [
    {
      files: [
        { type: 'page', path: 'astro/deploy.$.mdx', data: { title: 'Shared' } },
        { type: 'page', path: 'astro/deploy.cn.mdx', data: { title: 'CN' } },
      ],
      en: 'Shared',
      cn: 'CN',
    },
    {
      files: [
        { type: 'page', path: 'astro/deploy.$.mdx', data: { title: 'Shared' } },
        {
          type: 'page',
          path: '[framework]/deploy.cn.mdx',
          data: { title: 'CN', staticParams: astro },
        },
      ],
      en: 'Shared',
      cn: 'CN',
    },
    {
      files: [
        { type: 'page', path: 'astro/deploy.mdx', data: { title: 'EN' } },
        {
          type: 'page',
          path: '[framework]/deploy.$.mdx',
          data: { title: 'Shared', staticParams: astro },
        },
      ],
      en: 'EN',
      cn: 'Shared',
    },
    {
      files: [
        { type: 'page', path: 'astro/deploy.cn.mdx', data: { title: 'Static' } },
        {
          type: 'page',
          path: '[framework]/deploy.cn.mdx',
          data: { title: 'Dynamic', staticParams: astro },
        },
      ],
      cn: 'Static',
    },
  ];

  for (const { files, en, cn } of cases)
    // in any order
    for (const list of [files, files.toReversed()]) {
      const result = loader(
        { files: list },
        {
          baseUrl: '/',
          i18n: { languages: ['en', 'cn'], defaultLanguage: 'en' },
        },
      );
      const title = (locale: string) => result.getPage(['astro', 'deploy'], locale)?.data.title;
      expect([title('en'), title('cn')]).toEqual([en, cn]);
    }
});

test('Static params of a dynamic file', () => {
  const metas: Record<string, Record<string, string>[]> = {
    '[framework]/meta': [{ framework: 'waku' }, { framework: 'astro' }],
    '[framework]/meta.cn': [{ framework: 'waku' }],
  };
  const readStaticParams = (path: string) => metas[path];

  // the meta files of its language come first
  expect(getStaticParams('[framework]/deploy.cn.mdx', { readStaticParams })).toEqual([
    { framework: 'waku' },
  ]);
  // then those shared by every language
  expect(
    getStaticParams('[pm]/install.cn.mdx', {
      readStaticParams: (path) => (path === '[pm]/meta.$' ? [{ pm: 'npm' }] : undefined),
    }),
  ).toEqual([{ pm: 'npm' }]);
  // each name takes the nearest list that has it
  expect(
    getStaticParams('[framework]/[pm].mdx', {
      readStaticParams,
      staticParams: [{ pm: 'npm' }, { pm: 'pnpm' }],
    }),
  ).toEqual([
    { framework: 'waku', pm: 'npm' },
    { framework: 'waku', pm: 'pnpm' },
    { framework: 'astro', pm: 'npm' },
    { framework: 'astro', pm: 'pnpm' },
  ]);
  expect(
    getStaticParams('[framework]/deploy.mdx', {
      readStaticParams,
      staticParams: [{ framework: 'next' }],
    }),
  ).toEqual([{ framework: 'next' }]);
  expect(getStaticParams('[a]/page.mdx', { readStaticParams })).toBeUndefined();
  expect(() =>
    getStaticParams('[a]/[b].mdx', { readStaticParams, staticParams: [{ a: 'x' }] }),
  ).toThrowError('No value of "[b]" is listed for "[a]/[b].mdx"');

  // a folder is at the params that its pages fill, `{}` for a page at its literal path
  expect(
    getFolderParams([
      ['[framework]/deploy.mdx', [{ framework: 'waku' }]],
      ['[framework]/guides/[pm].cn.mdx', [{ framework: 'vue', pm: 'npm' }]],
      ['[framework]/page.mdx', undefined],
    ]),
  ).toEqual(
    new Map([
      ['[framework]', [{ framework: 'waku' }, { framework: 'vue' }, {}]],
      ['[framework]/guides', [{ framework: 'vue' }]],
    ]),
  );
  // in nested dynamic folders
  expect(
    getFolderParams([
      [
        '[v]/[framework]/deploy.mdx',
        [
          { v: 'v1', framework: 'waku' },
          { v: 'v1', framework: 'vue' },
        ],
      ],
      ['[v]/index.mdx', [{ v: 'v2' }]],
    ]),
  ).toEqual(
    new Map([
      [
        '[v]/[framework]',
        [
          { v: 'v1', framework: 'waku' },
          { v: 'v1', framework: 'vue' },
        ],
      ],
      ['[v]', [{ v: 'v1' }, { v: 'v2' }]],
    ]),
  );
});

test('Loader: custom props of a page', () => {
  const source = loader(
    {
      files: [
        {
          type: 'page',
          path: '[version]/index.mdx',
          data: { title: 'Install', staticParams: [{ version: 'v1' }] },
          dataAt: (params, custom) =>
            custom
              ? {
                  ...custom.data,
                  title: `${custom.data.title} ${params.version} ${custom.props.edition}`,
                }
              : { title: 'Install' },
        },
      ],
    },
    {
      baseUrl: '/',
      plugins: [
        {
          transformStorage({ storage }) {
            for (const file of storage.getFiles()) {
              const item = storage.read(file);
              if (item?.format === 'page')
                item.data = { ...item.data, title: `${item.data.title}!` };
            }
          },
        },
      ],
    },
  );

  expect(source.getPage(['v1'])?.data.title).toBe('Install!');
  // the data after plugins, with the props
  expect(source.getPage(['v1'], { props: { edition: 'pro' } })?.data.title).toBe('Install! v1 pro');
});

test('Loader: a page without a title is named after its file', () => {
  const source = loader(
    {
      files: [
        { type: 'page', path: 'getting-started.mdx', data: {} },
        {
          type: 'page',
          path: '[version]/install.mdx',
          data: { staticParams: [{ version: 'v1' }] },
          dataAt: () => ({}),
        },
      ],
    },
    {
      baseUrl: '/',
    },
  );

  expect(source.getPage(['getting-started'])?.data.title).toBe('Getting started');
  expect(source.getPage(['v1', 'install'], { props: {} })?.data.title).toBe('Install');
});

test('Loader: a localized page without a title is named after its file', () => {
  const source = loader(
    {
      files: [
        { type: 'page', path: 'getting-started.fr.mdx', data: {} },
        {
          type: 'page',
          path: '[version]/install.fr.mdx',
          data: { staticParams: [{ version: 'v1' }] },
          dataAt: () => ({}),
        },
      ],
    },
    {
      baseUrl: '/',
      i18n: { languages: ['en', 'fr'], defaultLanguage: 'en' },
    },
  );

  expect(source.getPage(['getting-started'], 'fr')?.data.title).toBe('Getting started');
  expect(source.getPage(['v1', 'install'], { language: 'fr', props: {} })?.data.title).toBe(
    'Install',
  );
});

test('Sort a folder without a title by its name', () => {
  const result = loader(
    {
      files: [
        { type: 'page', path: 'zoo/alpha/x.mdx', data: { title: 'X' } },
        { type: 'page', path: 'zoo/beta/index.mdx', data: { title: 'Beta' } },
        { type: 'page', path: 'zoo/beta/y.mdx', data: { title: 'Y' } },
        { type: 'page', path: 'zoo/gamma/z.mdx', data: { title: 'Z' } },
      ],
    },
    {
      baseUrl: '/docs',
      pageTree: { sort: { by: 'name' } },
    },
  );

  const zoo = result.pageTree.children[0];
  if (zoo.type !== 'folder') throw new Error('expected a folder');
  expect(zoo.children.map((node) => node.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
});

test('Resolve relative links of the dir parser', () => {
  const result = loader(
    {
      files: [
        { type: 'page', path: 'en/guide/a.mdx', data: { title: 'A' } },
        { type: 'page', path: 'en/guide/b.mdx', data: { title: 'B' } },
        { type: 'page', path: 'cn/guide/a.mdx', data: { title: 'A CN' } },
      ],
    },
    {
      baseUrl: '/docs',
      i18n: { languages: ['en', 'cn'], defaultLanguage: 'en', parser: 'dir' },
    },
  );

  expect(result.resolveHref('./b.mdx', result.getPage(['guide', 'a'], 'en')!)).toBe(
    '/en/docs/guide/b',
  );
  // the page of the fallback language
  expect(result.resolveHref('./b.mdx', result.getPage(['guide', 'a'], 'cn')!)).toBe(
    '/cn/docs/guide/b',
  );
});

test('Storage: delete a folder with its nested folders', () => {
  const page = (path: string) => ({ type: 'page' as const, path, data: { title: path } });
  const source = loader({
    baseUrl: '/',
    source: {
      files: ['index.mdx', 'drafts/one.mdx', 'drafts/nested/two.mdx'].map(page),
    },
    plugins: [
      {
        transformStorage({ storage }) {
          expect(storage.delete('drafts', true)).toBe(true);
          expect(storage.readDir('')).toEqual(['index.mdx']);
          expect(storage.readDir('drafts/nested')).toBeUndefined();
        },
      },
    ],
  });

  expect(source.getPages().map((page) => page.url)).toEqual(['/']);
  expect(source.getPageTree().fallback).toBeUndefined();
});

test('Storage: a page deleted and written again is listed once', () => {
  const source = loader({
    baseUrl: '/',
    source: { files: [{ type: 'page', path: 'guide.mdx', data: { title: 'Guide' } }] },
    plugins: [
      {
        transformStorage({ storage }) {
          const file = storage.read('guide.mdx')!;
          storage.delete('guide.mdx');
          storage.write('guide.mdx', file);
        },
      },
    ],
  });

  expect(source.getPageTree().children).toHaveLength(1);
});

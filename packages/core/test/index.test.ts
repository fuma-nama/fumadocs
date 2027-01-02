import { joinPath, splitPath } from '@/source/path';
import { describe, expect, test } from 'vitest';
import type { Folder, Item, Root } from '@/page-tree/definitions';
import { findNeighbour, findProjection, findSiblings } from '@/page-tree/utils';
import { getBreadcrumbItems } from '@/breadcrumb';
import { createI18nMiddleware, DefaultFormatter } from '@/i18n/middleware';
import { NextURL } from 'next/dist/server/web/next-url';
import { type NextFetchEvent, NextRequest } from 'next/server';
import { updateHref } from '@/dynamic-link';

test('Find Neighbours', () => {
  const tree: Root = {
    name: 'Docs',
    children: [
      {
        type: 'folder',
        name: 'Custom',
        children: [{ type: 'page', name: 'hello', url: '/hello' }],
      },
      { type: 'page', name: 'world', url: '/world' },
      { type: 'page', name: 'user', url: '/user' },
    ],
  };

  expect(findNeighbour(tree, '/hello')).toStrictEqual({
    previous: undefined,
    next: { type: 'page', name: 'world', url: '/world' },
  });

  expect(findNeighbour(tree, '/world')).toStrictEqual({
    previous: { type: 'page', name: 'hello', url: '/hello' },
    next: { type: 'page', name: 'user', url: '/user' },
  });

  expect(findNeighbour(tree, '/user')).toStrictEqual({
    previous: { type: 'page', name: 'world', url: '/world' },
    next: undefined,
  });
});

test('keeps a root section index in its navigation sequence', () => {
  const welcome: Item = { type: 'page', name: 'Welcome', url: '/welcome' };
  const index: Item = { type: 'page', name: 'Guide', url: '/guide' };
  const setup: Item = { type: 'page', name: 'Setup', url: '/guide/setup' };
  const changelog: Item = { type: 'page', name: 'Changelog', url: '/changelog' };
  const tree: Root = {
    name: 'Docs',
    children: [
      welcome,
      { type: 'folder', name: 'Guide', root: true, index, children: [setup] },
      changelog,
    ],
  };

  expect(findNeighbour(tree, index.url)).toEqual({ previous: undefined, next: setup });
  expect(findNeighbour(tree, setup.url)).toEqual({ previous: index, next: undefined });
  expect(findNeighbour(tree, welcome.url)).toEqual({ previous: undefined, next: changelog });
  expect(findNeighbour(tree, changelog.url)).toEqual({ previous: welcome, next: undefined });

  expect(findNeighbour(tree, index.url, { separateRoot: false })).toEqual({
    previous: welcome,
    next: setup,
  });
  expect(findNeighbour(tree, welcome.url, { separateRoot: false })).toEqual({
    previous: undefined,
    next: index,
  });
});

test('Find Neighbours isolates nested root folders', () => {
  const overview: Item = { type: 'page', name: 'Overview', url: '/v1/overview' };
  const sdkIntro: Item = { type: 'page', name: 'SDK Intro', url: '/v1/sdk/intro' };
  const sdkRef: Item = { type: 'page', name: 'SDK Ref', url: '/v1/sdk/ref' };
  const faq: Item = { type: 'page', name: 'FAQ', url: '/v1/faq' };
  const fallbackPage: Item = { type: 'page', name: 'Legacy', url: '/legacy' };
  const fallbackNext: Item = { type: 'page', name: 'Legacy Next', url: '/legacy/next' };
  const fallbackRootPage: Item = { type: 'page', name: 'Archive', url: '/archive' };
  const archiveNext: Item = { type: 'page', name: 'Archive Next', url: '/archive/next' };

  const tree: Root = {
    name: 'Docs',
    children: [
      {
        type: 'folder',
        name: 'v1',
        root: 'version',
        children: [
          overview,
          {
            type: 'folder',
            name: 'SDK',
            root: 'sdk',
            children: [sdkIntro, sdkRef],
          },
          faq,
        ],
      },
    ],
    fallback: {
      name: 'Fallback',
      children: [
        fallbackPage,
        {
          type: 'folder',
          name: 'Archive',
          root: true,
          children: [fallbackRootPage, archiveNext],
        },
        fallbackNext,
      ],
    },
  };

  expect(findNeighbour(tree, overview.url)).toEqual({ previous: undefined, next: faq });
  expect(findNeighbour(tree, faq.url)).toEqual({ previous: overview, next: undefined });
  expect(findNeighbour(tree, sdkIntro.url)).toEqual({ previous: undefined, next: sdkRef });
  expect(findNeighbour(tree, sdkRef.url)).toEqual({ previous: sdkIntro, next: undefined });
  expect(findNeighbour(tree, fallbackPage.url)).toEqual({
    previous: undefined,
    next: fallbackNext,
  });
  expect(findNeighbour(tree, fallbackNext.url)).toEqual({
    previous: fallbackPage,
    next: undefined,
  });
  expect(findNeighbour(tree, fallbackRootPage.url)).toEqual({
    previous: undefined,
    next: archiveNext,
  });
  expect(findNeighbour(tree, archiveNext.url)).toEqual({
    previous: fallbackRootPage,
    next: undefined,
  });
});

test('Find Projection', () => {
  const version = (name: string, children: Folder['children']): Folder => ({
    type: 'folder',
    name,
    root: 'version',
    $ref: { folder: name },
    children,
  });
  const sdk = (version: string, url: string): Folder => ({
    type: 'folder',
    name: 'Python',
    root: 'sdk',
    $ref: { folder: `${version}/python` },
    children: [{ type: 'page', name: 'Guide', url, $ref: `${version}/python/guide.mdx` }],
  });

  const v1 = version('v1', [sdk('v1', '/docs/v1/python/guide')]);
  const page = (v1.children[0] as Folder).children[0] as Item;
  // custom slugs: matched by file path, through nested root folders
  const v2 = version('v2', [sdk('v2', '/docs/v2-latest/py/guide')]);
  expect(findProjection(v1, v2, page)?.url).toBe('/docs/v2-latest/py/guide');

  // no page at the same relative path
  expect(findProjection(v1, version('v3', []), page)).toBeUndefined();
  // page outside of `from`
  const shared: Item = { type: 'page', name: 'Shared', url: '/docs/v1/shared', $ref: 'shared.mdx' };
  expect(findProjection(v1, v2, shared)).toBeUndefined();
  // without file paths
  expect(findProjection({ ...v1, $ref: undefined }, v2, page)).toBeUndefined();
});

describe('Path utilities', () => {
  test('resolve paths', () => {
    expect(joinPath('a', 'b')).toBe('a/b');
    expect(joinPath('/a', '')).toBe('a');
    expect(joinPath('a/', '/b')).toBe('a/b');

    expect(joinPath('a/', '../b/c')).toBe('b/c');
    expect(joinPath('a/', './b/c')).toBe('a/b/c');
  });

  test('split paths', () => {
    expect(splitPath('a/b/c')).toEqual(['a', 'b', 'c']);
    expect(splitPath('a//c')).toEqual(['a', 'c']);
    expect(splitPath('/a/c')).toEqual(['a', 'c']);
  });
});

test('Breadcrumbs', () => {
  const tree: Root = {
    name: 'Hello World',
    children: [
      {
        type: 'page',
        name: 'Introduction',
        url: '/',
      },
      {
        type: 'page',
        name: 'Hello World',
        url: '/docs',
      },
      {
        type: 'page',
        name: 'Hello World',
        url: '/docs/test',
      },
      {
        type: 'page',
        name: 'Fumadocs',
        url: '/docs/test2',
      },
      {
        type: 'folder',
        name: 'Hello World',
        index: {
          type: 'page',
          name: 'World',
          url: '/docs/folder',
        },
        children: [],
      },
    ],
  };

  expect(getBreadcrumbItems('/docs/folder', tree, { includePage: true })).toStrictEqual([
    { name: 'World', url: '/docs/folder' },
  ]);

  expect(getBreadcrumbItems('/invalid', tree)).toMatchInlineSnapshot(`[]`);

  const treeWithRoot: Root = {
    name: 'Docs',
    children: [
      {
        type: 'folder',
        name: 'Framework',
        root: true,
        index: { type: 'page', name: 'Introduction', url: '/docs' },
        children: [
          {
            type: 'folder',
            name: 'Guides',
            index: { type: 'page', name: 'Guides', url: '/docs/guides' },
            children: [
              {
                type: 'page',
                name: 'Getting Started',
                url: '/docs/guides/getting-started',
              },
            ],
          },
        ],
      },
    ],
  };
  expect(
    getBreadcrumbItems('/docs/guides/getting-started', treeWithRoot, {
      includeRoot: true,
      includePage: true,
    }),
  ).toStrictEqual([
    { name: 'Framework', url: '/docs' },
    { name: 'Guides', url: '/docs/guides' },
    { name: 'Getting Started', url: '/docs/guides/getting-started' },
  ]);

  expect(
    getBreadcrumbItems('/docs/guides/getting-started', treeWithRoot, {
      includeRoot: false,
      includePage: true,
    }),
  ).toStrictEqual([
    { name: 'Guides', url: '/docs/guides' },
    { name: 'Getting Started', url: '/docs/guides/getting-started' },
  ]);

  expect(
    getBreadcrumbItems('/docs/guides/getting-started', treeWithRoot, {
      includeRoot: { url: '/custom-root' },
      includePage: true,
    }),
  ).toStrictEqual([
    { name: 'Framework', url: '/custom-root' },
    { name: 'Guides', url: '/docs/guides' },
    { name: 'Getting Started', url: '/docs/guides/getting-started' },
  ]);
});

test('I18n: Format URL', () => {
  expect(DefaultFormatter.get(new NextURL('https://fumadocs.dev/en'))).toBe('en');
  expect(DefaultFormatter.get(new NextURL('https://fumadocs.dev/en/test'))).toBe('en');
  expect(DefaultFormatter.get(new NextURL('https://fumadocs.dev'))).toBeUndefined();
  expect(
    DefaultFormatter.get(
      new NextURL('https://fumadocs.dev/docs', {
        nextConfig: {
          basePath: '/docs',
        },
      }),
    ),
  ).toBeUndefined();
  expect(
    DefaultFormatter.get(
      new NextURL('https://fumadocs.dev/docs/en/test', {
        nextConfig: {
          basePath: '/docs',
        },
      }),
    ),
  ).toBe('en');

  expect(DefaultFormatter.add(new NextURL('https://fumadocs.dev'), 'cn').href).toBe(
    'https://fumadocs.dev/cn/',
  );
  expect(
    DefaultFormatter.add(
      new NextURL('https://fumadocs.dev/docs', {
        nextConfig: {
          basePath: '/docs',
        },
      }),
      'cn',
    ).href,
  ).toBe('https://fumadocs.dev/docs/cn/');

  expect(DefaultFormatter.remove(new NextURL('https://fumadocs.dev/en')).href).toBe(
    'https://fumadocs.dev/',
  );
  expect(DefaultFormatter.remove(new NextURL('https://fumadocs.dev/en/test/hello')).href).toBe(
    'https://fumadocs.dev/test/hello',
  );
  expect(
    DefaultFormatter.remove(
      new NextURL('https://fumadocs.dev/docs/en', {
        nextConfig: {
          basePath: '/docs',
        },
      }),
    ).href,
  ).toBe('https://fumadocs.dev/docs/');
});

test('I18n: Ignore unsupported locale cookies', () => {
  const middleware = createI18nMiddleware({
    languages: ['en', 'fr'],
    defaultLanguage: 'en',
    hideLocale: 'always',
  });
  const rewriteOf = (cookie: string) => {
    const request = new NextRequest('https://fumadocs.dev/docs', { headers: { cookie } });
    const res = middleware(request, {} as NextFetchEvent) as Response;
    return res.headers.get('x-middleware-rewrite');
  };

  expect(rewriteOf('FD_LOCALE=fr')).toBe('https://fumadocs.dev/fr/docs');
  expect(rewriteOf('FD_LOCALE=de')).toBe('https://fumadocs.dev/en/docs');
});

const tree: Root = {
  name: 'docs',
  children: [
    {
      type: 'folder',
      name: 'test',
      index: {
        type: 'page',
        name: 'Page 1',
        url: '/page-1',
      },
      children: [
        {
          type: 'page',
          name: 'Page 2',
          url: '/page-2',
        },
        {
          type: 'page',
          name: 'Page 3',
          url: '/page-3',
        },
      ],
    },
    {
      type: 'page',
      name: 'Page 4',
      url: '/page-4',
    },
  ],
};

test('findSiblings', () => {
  expect(findSiblings(tree, '/page-1')).toMatchInlineSnapshot(`
    [
      {
        "name": "Page 2",
        "type": "page",
        "url": "/page-2",
      },
      {
        "name": "Page 3",
        "type": "page",
        "url": "/page-3",
      },
    ]
  `);
});

test('Dynamic Link: update href', () => {
  expect(updateHref('/[lang]/test', {})).toBe('/test');
  expect(updateHref('/[lang]/test', { lang: 'en' })).toBe('/en/test');
  expect(updateHref('/[lang]/test', { lang: ['en', 'cn'] })).toBe('/en/cn/test');

  // relative -> relative
  expect(updateHref('[lang]/test', {})).toBe('test');
});

test('Dynamic Link: multiple params', () => {
  const params = { lang: 'en', version: 'v2' };
  expect(updateHref('/[lang]/[version]/test', params)).toBe('/en/v2/test');
  expect(updateHref('/[lang]/docs/[lang]', params)).toBe('/en/docs/en');
  expect(updateHref('/[lang]/[version]/test', { version: 'v2' })).toBe('/v2/test');
  expect(updateHref('/[lang]/[version]/test', { lang: ['en', 'us'], version: 'v2' })).toBe(
    '/en/us/v2/test',
  );
  expect(updateHref('/[lang]/[version]/test', { lang: [], version: 'v2' })).toBe('/v2/test');
});

test('Dynamic Link: query & hash', () => {
  const params = { lang: 'en', version: 'v2' };
  expect(updateHref('/[lang]/docs?v=[version]#[version]', params)).toBe('/en/docs?v=v2#v2');
  // brackets that aren't params
  expect(updateHref('/[lang]/docs?filter[name]=x&ids[]=1#a[0]', params)).toBe(
    '/en/docs?filter[name]=x&ids[]=1#a[0]',
  );
});

import { expect, test } from 'vitest';
import { z } from 'zod';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { loader } from 'fumadocs-core/source';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { doc, docs, docsAsync, meta } from '@/runtime/macro';

const compiled = (frontmatter: object, lastModified?: Date) => ({
  default: () => null,
  toc: [],
  structuredData: { headings: [], contents: [] },
  frontmatter,
  lastModified,
});

test('keep collection dir outside the project in file paths', async () => {
  const outside = await doc({
    base: '../content/docs',
    entries: { './a.mdx': compiled({}), 'b/c.mdx': compiled({}) },
  });
  const absolute = await doc({ base: '/content/docs', entries: { './a.mdx': compiled({}) } });

  expect(outside.entries.map((entry) => entry.info.fullPath)).toEqual([
    '../content/docs/a.mdx',
    '../content/docs/b/c.mdx',
  ]);
  expect(absolute.entries[0].info.fullPath).toBe('/content/docs/a.mdx');
});

test('the schema validates the data of files, its defaults and transforms apply', async () => {
  const schema = pageSchema.extend({
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
  });
  const collection = await doc({
    base: 'content/docs',
    entries: { 'index.mdx': compiled({ title: 'Home', date: '1970-01-01' }, new Date(1)) },
    schema,
  });

  // the date of Git isn't declared by the schema, it isn't validated
  expect(collection.get('index.mdx')).toMatchObject({
    title: 'Home',
    date: new Date(0),
    tags: [],
    lastModified: new Date(1),
  });

  await expect(
    doc({
      base: 'content/docs',
      entries: { 'index.mdx': compiled({ title: 1, date: '1970-01-01' }) },
      schema,
    }),
  ).rejects.toThrowErrorMatchingInlineSnapshot(`
    [Error: [MDX] invalid frontmatter in content/docs/index.mdx:
    - title: Invalid input: expected string, received number]
  `);
});

test('a schema function receives the file', async () => {
  const paths: string[] = [];
  await meta({
    base: 'content/docs',
    entries: { 'meta.json': { default: { pages: ['index'] } } },
    schema: ({ path }) => {
      paths.push(path);
      return z.strictObject({ pages: z.array(z.string()) });
    },
  });

  expect(paths).toEqual(['content/docs/meta.json']);
});

test('async schemas validate every file, the loader reads them synchronously', async () => {
  const schema: StandardSchemaV1<object, object> = {
    '~standard': {
      version: 1,
      vendor: 'test',
      validate: async (value) => ({ value: { ...(value as object), checked: true } }),
    },
  };
  const collection = await docs({
    base: 'content/docs',
    docs: {
      entries: {
        'index.mdx': compiled({ title: 'Home' }),
        '[framework]/deploy.mdx': compiled({
          _frontmatterCode: ({ framework }: { framework: string }) => ({ title: framework }),
        }),
      },
      schema,
    },
    meta: {
      entries: {
        '[framework]/meta.ts': {
          staticParams: [{ framework: 'waku' }],
          default: ({ framework }: { framework: string }) => ({ title: framework.toUpperCase() }),
        },
      },
      schema,
    },
  });
  const source = loader({ baseUrl: '/', source: collection.toFumadocsSource() });

  expect(source.getPage([])!.data).toMatchObject({ title: 'Home', checked: true });
  expect(source.getPage(['waku', 'deploy'])!.data).toMatchObject({ title: 'waku', checked: true });
  expect(source.getPageTree().children[1]).toMatchObject({ name: 'WAKU' });
  expect(collection.getPage('[framework]/deploy.mdx', { framework: 'waku' })).toMatchObject({
    title: 'waku',
    checked: true,
  });
});

test('the pages of a dynamic file are validated at their params', async () => {
  const schema = pageSchema.extend({ framework: z.string().default('none') });
  const deploy = {
    title: 'Deploy',
    staticParams: [{ framework: 'next' }, { framework: 'waku' }],
    _frontmatterCode: (props: { framework?: string }) => ({ description: `on ${props.framework}` }),
  };
  const metaFile = {
    staticParams: [{ framework: 'next' }],
    default: ({ framework }: { framework: string }) => ({ title: framework.toUpperCase() }),
  };
  const collection = await docs({
    base: 'content/docs',
    docs: {
      entries: { '[framework]/deploy.mdx': compiled(deploy, new Date(1)) },
      schema,
    },
    meta: { entries: { '[framework]/meta.ts': metaFile }, schema: metaSchema },
  });

  // the file itself has no params, the code doesn't run for it
  const file = collection.getPage('[framework]/deploy.mdx')!;
  expect(file).not.toHaveProperty('_frontmatterCode');
  expect(file.description).toBeUndefined();

  const next = collection.getPage('[framework]/deploy.mdx', { framework: 'next' })!;
  expect(next).toMatchObject({
    title: 'Deploy',
    description: 'on next',
    framework: 'none',
    lastModified: new Date(1),
  });
  // a page exists only at the params that the file lists
  expect(collection.getPage('[framework]/deploy.mdx', { framework: 'astro' })).toBeUndefined();

  // its own list replaces its folder's, the meta file runs at the params of its pages
  const source = loader({ baseUrl: '/', source: collection.toFumadocsSource() });
  expect(source.getPage(['waku', 'deploy'])!.data.description).toBe('on waku');
  expect(source.getPageTree().children.map((node) => node.name)).toEqual(['NEXT', 'WAKU']);

  // a page that the file lists is validated with the collection
  await expect(
    docs({
      base: 'content/docs',
      docs: {
        entries: {
          '[framework]/deploy.mdx': compiled({ ...deploy, _frontmatterCode: () => ({ title: 1 }) }),
        },
        schema,
      },
      meta: { entries: {} },
    }),
  ).rejects.toThrow(/invalid frontmatter in content\/docs\/\[framework\]\/deploy\.mdx:\n- title/);
});

test('pages are listed by the data that the loader reads', async () => {
  const collection = await docs({
    base: 'content/docs',
    docs: {
      entries: {
        '[framework]/deploy.mdx': compiled({
          title: 'Deploy',
          staticParams: [{ framework: 'next' }],
        }),
        '[framework]/code.mdx': compiled({
          title: 'Code',
          _frontmatterCode: ({ framework }: { framework: string }) => ({ title: framework }),
        }),
      },
      // drops `staticParams`
      schema: z.object({ title: z.string() }),
    },
    meta: {
      entries: {
        '[framework]/meta.json': {
          default: { staticParams: [{ framework: 'next' }, { framework: 'waku' }] },
        },
      },
    },
  });
  const source = loader({ baseUrl: '/', source: collection.toFumadocsSource() });

  expect(source.getPages().map((page) => page.url)).toEqual([
    '/next/deploy',
    '/waku/deploy',
    '/next/code',
    '/waku/code',
  ]);
  expect(source.getPage(['waku', 'deploy'])!.data).toBe(
    collection.getPage('[framework]/deploy.mdx', { framework: 'waku' }),
  );

  // the loader reads the params of files outside the collection
  const files = collection.toFumadocsSource().files;
  expect(() =>
    loader({
      baseUrl: '/',
      source: {
        files: [
          ...files,
          {
            type: 'meta',
            path: '[framework]/meta.json',
            data: { staticParams: [{ framework: 'astro' }] },
          },
        ],
      },
    }),
  ).toThrow(/\[framework\]\/deploy\.mdx doesn't list the params \{"framework":"astro"\}/);
});

test('a meta file in code outside dynamic folders lists the params it returns', async () => {
  const collection = await docs({
    base: 'content/docs',
    docs: { entries: { '[framework]/deploy.mdx': compiled({ title: 'Deploy' }) } },
    meta: {
      entries: { 'meta.ts': { default: () => ({ staticParams: [{ framework: 'waku' }] }) } },
    },
  });
  const source = loader({ baseUrl: '/', source: collection.toFumadocsSource() });

  expect(source.getPages().map((page) => page.url)).toEqual(['/waku/deploy']);
});

test('a dynamic file that no params fill is at no params', async () => {
  const collection = await docsAsync({
    base: 'content/docs',
    docs: {
      head: {
        '[framework]/index.mdx': {
          frontmatter: { _frontmatterCode: () => ({ title: 'Code' }) },
        },
        // filled by the meta file of its folder, its code reads the params
        '[lang]/index.mdx': {
          frontmatter: {
            _frontmatterCode: ({ lang }: { lang: string }) => ({ title: lang.toUpperCase() }),
          },
        },
      },
      body: {
        '[framework]/index.mdx': async () => compiled({}),
        '[lang]/index.mdx': async () => compiled({}),
      },
      schema: pageSchema,
    },
    meta: {
      entries: {
        'meta.json': { default: { staticParams: [{ lang: 'en' }] } },
        // its pages are at no params, so is the meta file
        '[framework]/meta.ts': {
          default: ({ framework = 'Framework' }: { framework?: string }) => ({ title: framework }),
        },
      },
    },
  });
  const source = loader({ baseUrl: '/', source: collection.toFumadocsSource() });

  expect(source.getPage(['[framework]'])!.data.title).toBe('Code');
  expect(source.getPage(['en'])!.data.title).toBe('EN');
  expect(source.getPageTree().children[1]).toMatchObject({ type: 'folder', name: 'Framework' });
});

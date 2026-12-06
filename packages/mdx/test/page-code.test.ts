import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, expectTypeOf, test } from 'vitest';
import { createElement, isValidElement, type FC } from 'react';
import type { MDXProps } from 'mdx/types';
import { loader, type MetaData, type PageData } from 'fumadocs-core/source';
import type { TOCItemType } from 'fumadocs-core/toc';
import { applyMdxPreset, defineDocs, type DocCollection } from '@/config';
import { buildConfig } from '@/config/build';
import { createCore, type Core } from '@/core';
import { createRolldownEvaluator } from '@/rolldown/evaluate';
import { createMdxLoader } from '@/loaders/mdx';
import type { CompiledMDXProperties } from '@/loaders/mdx/build';
import { createMetaLoader } from '@/loaders/meta';
import { runModule } from '@/loaders/mdx/code';
import { browser } from '@/runtime/browser';
import { toFumadocsSource, type DocCollectionEntry } from '@/runtime/server';
import remarkMath from 'remark-math';

test('the frontmatter and meta files in code', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'page-code-'));
  await fs.mkdir(path.join(dir, '[framework]'));
  await fs.writeFile(
    path.join(dir, 'names.ts'),
    'export const names = { next: "Next.js", waku: "Waku" };',
  );
  const metaFile = path.join(dir, '[framework]/meta.ts');
  await fs.writeFile(
    metaFile,
    `import { names } from '../names';
export const staticParams = [{ framework: 'next' }, { framework: 'waku' }];
export default ({ framework }: { framework: keyof typeof names }) => ({ title: names[framework] });`,
  );
  const files = {
    deploy: path.join(dir, '[framework]/deploy.mdx'),
    home: path.join(dir, 'index.mdx'),
    invalid: path.join(dir, 'invalid.mdx'),
    named: path.join(dir, '[framework]/named.mdx'),
    math: path.join(dir, 'math.mdx'),
  };
  await fs.writeFile(
    files.deploy,
    `---
title: Deploy
---

import { names } from '../names';
import { Card } from './card';
export const frontmatter = {

  description: \`Deploy on \${names[props.framework]}\`,
};
`,
  );
  // the block of the export can have other statements
  await fs.writeFile(
    files.home,
    `export const name = 'Home';\nexport const frontmatter = { title: name };\n`,
  );
  await fs.writeFile(files.invalid, `export const frontmatter = { title: 1 };\n`);
  // JSX in the block, `props` on a static page, and syntax of a plugin in the content
  await fs.writeFile(
    files.math,
    'export function Note() { return <b>note</b>; }\nexport const frontmatter = { title: props.title ?? "Math" };\n\n$x_{\\alpha}$\n',
  );
  // the required title of a dynamic page only in code, an import after it, another declarator stays
  await fs.writeFile(
    files.named,
    `export const frontmatter = { title: names[props.framework] }, label = 'x';\nimport { names } from '../names';\n\n{label}\n`,
  );

  const core = createCore({
    environment: 'vite',
    configPath: path.join(dir, 'source.config.ts'),
    outDir: dir,
    evaluate: createRolldownEvaluator(dir),
  });
  // the compiler of a collection parses its pages with the syntax of its plugins
  const mdxOptions = applyMdxPreset({ remarkPlugins: [remarkMath] });
  await core.init({
    config: buildConfig({ docs: defineDocs({ dir, docs: { mdxOptions, async: false } }) }, dir),
  });
  const mdx = createMdxLoader({ getCore: async () => core });
  const dependencies: string[] = [];
  const load = async (filePath: string, query: Record<string, string>, loader = mdx) =>
    (await loader.load({
      filePath,
      query: { collection: 'docs', ...query },
      getSource: () => fs.readFile(filePath, 'utf-8'),
      development: false,
      compiler: { addDependency: (file) => dependencies.push(file) },
    }))!.code;

  // the frontmatter runs at build time with the imports it reads, for each params
  const head = await load(files.deploy, { only: 'frontmatter' });
  expect(head).toContain(
    '"{\\"framework\\":\\"waku\\"}":{"title":"Deploy","description":"Deploy on Waku"}',
  );
  expect(dependencies).toContain(path.join(await fs.realpath(dir), 'names.ts'));
  // the result is cached until a file it reads changes
  const names = path.join(dir, 'names.ts');
  await fs.writeFile(names, 'export const names = { next: "Next.js", waku: "Waku 2" };');
  await fs.utimes(names, new Date(), new Date(Date.now() + 10_000));
  expect(await load(files.deploy, { only: 'frontmatter' })).toContain(
    '"description":"Deploy on Waku 2"',
  );
  await fs.writeFile(names, 'export const names = { next: "Next.js", waku: "Waku" };');
  await fs.utimes(names, new Date(), new Date(Date.now() + 20_000));
  // the page compiles once with the frontmatter of each params, its content doesn't run the code
  const page = await load(files.deploy, {});
  expect(page).toContain('"description": "Deploy on Waku"');
  expect(page).not.toContain('names[props.framework]');
  // fields of the schema can be in code only, and the schema validates them
  expect(await load(files.home, { only: 'frontmatter' })).toContain('"title":"Home"');
  // the other statements of its block stay in the page
  expect(await load(files.home, {})).toMatch(/name = ['"]Home/);
  await expect(load(files.invalid, { only: 'frontmatter' })).rejects.toThrow(/title/);
  expect(await load(files.math, { only: 'frontmatter' })).toContain('"title":"Math"');
  expect(await load(files.named, { only: 'frontmatter' })).toContain(
    '"{\\"framework\\":\\"next\\"}":{"title":"Next.js"}',
  );

  // Sätteri parses them with the features of the collection
  const satteriCore = createCore({
    environment: 'vite',
    outDir: dir,
    evaluate: createRolldownEvaluator(dir),
  });
  const satteriOptions = { features: { math: true } };
  await satteriCore.init({
    config: buildConfig(
      { docs: defineDocs({ dir, docs: { compiler: 'satteri', satteriOptions, async: false } }) },
      dir,
    ),
  });
  const satteri = createMdxLoader({ getCore: async () => satteriCore });
  expect(await load(files.math, { only: 'frontmatter' }, satteri)).toContain('"title":"Math"');
  const satteriPage = await load(files.deploy, {}, satteri);
  expect(satteriPage).toContain('Deploy on Waku');
  expect(satteriPage).not.toContain('names[props.framework]');

  // the meta loader runs a meta file in code for each folder of its params, validated by the schema
  const meta = createMetaLoader({ getCore: async () => core });
  const loadMeta = async (filePath: string) => {
    const out = await meta.load({
      filePath,
      query: { collection: 'docs' },
      getSource: () => fs.readFile(filePath, 'utf-8'),
      development: false,
      compiler: { addDependency: (file) => dependencies.push(file) },
    });
    return JSON.parse(out!.code.slice('export default '.length));
  };
  dependencies.length = 0;
  const metaData = await loadMeta(metaFile);
  expect(metaData._dataAt).toEqual({
    '{"framework":"next"}': { staticParams: expect.any(Array), title: 'Next.js' },
    '{"framework":"waku"}': { staticParams: expect.any(Array), title: 'Waku' },
  });
  expect(dependencies).toContain(path.join(await fs.realpath(dir), 'names.ts'));
  const badFile = path.join(dir, 'bad/meta.ts');
  await fs.mkdir(path.dirname(badFile));
  await fs.writeFile(badFile, 'export default { pages: 1 };');
  await expect(loadMeta(badFile)).rejects.toThrow(/pages/);

  const source = loader({
    baseUrl: '/',
    source: toFumadocsSource(
      [
        {
          info: { path: '[framework]/deploy.mdx', fullPath: files.deploy },
          title: 'Deploy',
          _content: async () => ({}),
          _frontmatterAt: {
            '{"framework":"next"}': { title: 'Deploy', description: 'Deploy on Next.js' },
            '{"framework":"waku"}': { title: 'Deploy', description: 'Deploy on Waku' },
          },
        } as never,
      ],
      [{ info: { path: '[framework]/meta.ts', fullPath: metaFile }, ...metaData }],
    ),
  });
  expect(source.getPageTree().children.map((node) => node.name)).toEqual(['Next.js', 'Waku']);
  expect(source.getPage(['waku', 'deploy'])?.data).toMatchObject({
    description: 'Deploy on Waku',
  });

  await fs.rm(dir, { recursive: true });
});

test('the outputs of a collection with its own options read the props', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'page-code-'));
  const file = path.join(dir, 'index.mdx');
  await fs.writeFile(file, '---\ntitle: Home\n---\n\n## Hello {props.name}\n\n[Link](/a)\n');
  const docs = (compiler?: 'satteri') =>
    defineDocs({
      dir,
      docs: {
        postprocess: { extractLinkReferences: true, includeProcessedMarkdown: true },
        ...(compiler ? { compiler } : { mdxOptions: applyMdxPreset() }),
      },
    });

  for (const compiler of [undefined, 'satteri'] as const) {
    const core = createCore({ environment: 'vite', outDir: dir });
    await core.init({ config: buildConfig({ docs: docs(compiler) }, dir) });
    const { code } = (await createMdxLoader({ getCore: async () => core }).load({
      filePath: file,
      query: { collection: 'docs' },
      getSource: () => fs.readFile(file, 'utf-8'),
      development: false,
      compiler: { addDependency() {} },
    }))!;
    for (const name of ['toc', 'structuredData', 'extractedReferences'])
      expect(code).toMatch(new RegExp(`(const|let) ${name} = \\(?props\\)? =>`));
    expect(code).toContain('function _markdown(props)');
    expect(code).toContain('_headingIds');
  }
});

test('page props render the content and outputs of a page', async () => {
  const { server, toFumadocsSource: toSource } = await import('@/runtime/server');
  const { asMarkdown, jsxComponents } = await import('fumadocs-core/server');
  type Props = { framework: string; name?: string; components?: Record<string, FC> };
  const create = server<
    { docs: DocCollection },
    { DocData: { docs: unknown }; DocHead: { docs: unknown } }
  >();
  const frontmatter = { title: 'Home', staticParams: [{ framework: 'next' }] };
  const file = '[framework]/index.mdx';
  const compiled = {
    frontmatter,
    default: () => null,
    // like the compiled outputs, with `<ProductName />` from the MDX components
    // it reads its params, which the entry of the file doesn't have
    toc: (props: Props) => [
      { title: `${props.framework.toString()} ${props.name}`, url: '#a', depth: 2 },
    ],
    structuredData: (props: Props) => [
      { id: 'a', content: ` ${props.framework} ${props.name} ` },
      { content: ' ' },
      { content: createElement(props.components!.ProductName) },
    ],
    _markdown: (props: Props) =>
      asMarkdown()
        ? [
            `${props.framework} ${props.name} `,
            createElement(jsxComponents(props.components).ProductName),
          ]
        : null,
  };
  const docs = await create.doc('docs', '', { [file]: compiled });
  const lazy = await create.docLazy(
    'docs',
    '',
    { [file]: frontmatter },
    { [file]: async () => compiled },
  );
  function ProductName() {
    asMarkdown();
    return 'Fumadocs';
  }
  const source = loader({ baseUrl: '/', source: toSource(docs, []) });

  // the outputs are values for the path params
  const next = source.getPage(['next'])!;
  expect(next.data.toc[0].title).toBe('next undefined');
  const props = { name: 'Fuma', components: { ProductName } };
  const page = source.getPage(['next'], { props })!;
  expect(page.url).toBe('/next');
  expect(page.data.toc[0].title).toBe('next Fuma');
  // read without rendering: components stay as tags, records are trimmed, empty ones are left out
  expect(page.data.structuredData).toEqual({
    headings: [{ id: 'a', content: 'next Fuma' }],
    contents: [{ heading: 'a', content: '<ProductName />' }],
  });
  await expect(page.data.getText('processed')).resolves.toBe('next Fuma Fumadocs');

  // loaded asynchronously, components render, the unbound page isn't rendered for it
  const lazyPage = loader({ baseUrl: '/', source: toSource(lazy, []) }).getPage(['next'], {
    props,
  })!;
  await expect(lazyPage.data.structuredData()).resolves.toEqual({
    headings: [{ id: 'a', content: 'next Fuma' }],
    contents: [{ heading: 'a', content: 'Fumadocs' }],
  });
  // loading a page renders none of its outputs, its structured data is read like in an eager entry
  const lazyData = await lazyPage.data.load();
  expect(lazyData.toc[0].title).toBe('next Fuma');
  expect(lazyData.structuredData).toEqual(page.data.structuredData);

  // on the client, a page is its file at the params that the server sends, the same page for the same params
  const { createClientLoader } = await import('@/runtime/browser');
  const client = createClientLoader<CompiledMDXProperties>(
    { [file]: async () => compiled as never },
    {
      id: 'page-props',
      component: () => null,
    },
  );
  const loaded = await client.preload(file, { framework: 'next' });
  expect(loaded.toc[0].title).toBe('next undefined');
  expect(client.getComponent(file, { framework: 'next' })).toBe(
    client.getComponent(file, { framework: 'next' }),
  );
  expect(client.getComponent(file, { framework: 'waku' })).not.toBe(
    client.getComponent(file, { framework: 'next' }),
  );
});

test('the client loader types the exports of a page', () => {
  const config = { docs: defineDocs({}) };
  const create = browser<
    typeof config,
    { DocData: Record<string, unknown>; DocHead: { docs: { lastModified?: Date } } }
  >();

  create.doc('docs', {}).createClientLoader({
    component({ frontmatter, default: MDX, toc, lastModified }) {
      expectTypeOf(frontmatter.title).toBeString();
      expectTypeOf(MDX).toEqualTypeOf<FC<MDXProps>>();
      expectTypeOf(toc).toEqualTypeOf<TOCItemType[]>();
      expectTypeOf(lastModified).toEqualTypeOf<Date | undefined>();
      return null;
    },
  });
});

test('values in code that are not data', async () => {
  // in the package, so the output resolves React
  const dir = await fs.mkdtemp(path.join(import.meta.dirname, '.code-values-'));
  const other = path.join(dir, 'other');
  await fs.mkdir(path.join(dir, '[framework]'));
  await fs.mkdir(path.join(dir, 'folder'));
  await fs.mkdir(other);
  await fs.writeFile(
    path.join(dir, 'icon.tsx'),
    'export function Icon({ name }: { name?: string }) { return name ?? null; }',
  );
  const files = {
    home: path.join(dir, 'index.mdx'),
    page: path.join(dir, '[framework]/page.mdx'),
    meta: path.join(dir, '[framework]/meta.tsx'),
    folder: path.join(dir, 'folder/meta.tsx'),
    transformed: path.join(other, 'index.mdx'),
  };
  await fs.writeFile(
    files.home,
    `---\ntitle: Home\n---\n\nimport { Icon } from './icon';\nexport const frontmatter = { icon: <Icon />, description: 'Hi' };\n\n# Hello\n`,
  );
  await fs.writeFile(
    files.page,
    // an element for one params, the YAML for the other
    `---\ntitle: Page\nicon: Book\n---\n\nimport { Icon } from '../icon';\nexport const frontmatter = props.framework === 'next' ? { icon: <Icon name="next" /> } : {};\n`,
  );
  await fs.writeFile(
    files.meta,
    `import { Icon } from '../icon';
export const staticParams = [{ framework: 'next' }, { framework: 'waku' }];
export default ({ framework }: { framework: string }) => ({ title: framework, icon: framework === 'next' ? 'Rocket' : <Icon name={framework} /> });`,
  );
  await fs.writeFile(
    files.folder,
    // a parenthesized default export, and a binding named like the generated one
    `import { Icon } from '../icon';\nconst _meta = 'Folder';\nexport default ({ title: _meta, icon: <Icon name="folder" /> });`,
  );
  await fs.writeFile(
    files.transformed,
    `import { Icon } from '../icon';\nexport const frontmatter = { title: 'Other', icon: <Icon /> };\n`,
  );

  const { pageSchema } = await import('fumadocs-core/source/schema');
  const { z } = await import('zod');
  const config = {
    docs: defineDocs({ dir, docs: { files: ['*.mdx', '\\[framework\\]/*.mdx'] } }),
    satteri: defineDocs({ dir, docs: { compiler: 'satteri', files: ['*.mdx'] } }),
    other: defineDocs({
      dir: other,
      docs: { schema: pageSchema.extend({ icon: z.custom().transform((icon) => [icon]) }) },
    }),
  };
  const core = createCore({
    environment: 'vite',
    outDir: dir,
    evaluate: createRolldownEvaluator(dir),
  });
  await core.init({ config: buildConfig(config, dir) });
  const load = async (filePath: string, query: Record<string, string>, loader: 'mdx' | 'meta') => {
    const out = await (loader === 'mdx' ? createMdxLoader : createMetaLoader)({
      getCore: async () => core,
    }).load({
      filePath,
      query: { collection: 'docs', ...query },
      getSource: () => fs.readFile(filePath, 'utf-8'),
      development: false,
      compiler: { addDependency() {} },
    });
    // run the output where its file is
    return runModule(core, filePath, out!.code, () => undefined);
  };
  const name = (icon: unknown) => (icon as { props: { name?: string } }).props.name;

  try {
    // the elements are from the code, the other values from the validated data
    for (const frontmatter of [
      (await load(files.home, { only: 'frontmatter' }, 'mdx')).default,
      (await load(files.home, {}, 'mdx')).frontmatter,
      (await load(files.home, { collection: 'satteri' }, 'mdx')).frontmatter,
    ] as Record<string, unknown>[]) {
      expect(frontmatter).toMatchObject({ title: 'Home', description: 'Hi' });
      expect(isValidElement(frontmatter.icon)).toBe(true);
    }

    const head = (await load(files.page, { only: 'frontmatter' }, 'mdx')).default;
    const meta = (await load(files.meta, {}, 'meta')).default as MetaData;
    const folder = (await load(files.folder, {}, 'meta')).default as MetaData;
    expect(folder.title).toBe('Folder');
    expect(name(folder.icon)).toBe('folder');

    const source = loader({
      baseUrl: '/',
      source: toFumadocsSource(
        [
          {
            info: { path: '[framework]/page.mdx', fullPath: files.page },
            _content: async () => ({}),
            ...(head as object),
          } as never as DocCollectionEntry<string, PageData>,
        ],
        [
          { info: { path: '[framework]/meta.tsx', fullPath: files.meta }, ...meta },
          { info: { path: 'folder/meta.tsx', fullPath: files.folder }, ...folder },
        ],
      ),
    });
    const nodes = source.getPageTree().children as { name: string; icon: unknown }[];
    expect(nodes.map((node) => node.name)).toEqual(['Folder', 'next', 'waku']);
    expect(name(nodes[0].icon)).toBe('folder');
    // the values in code of one params don't replace the data of the others
    expect(nodes[1].icon).toBe('Rocket');
    expect(name(nodes[2].icon)).toBe('waku');
    const page = source.getPage(['next', 'page'])!.data;
    expect(page.title).toBe('Page');
    expect(name(page.icon)).toBe('next');
    expect(source.getPage(['waku', 'page'])!.data.icon).toBe('Book');

    // the schema can validate them but not transform them
    await expect(
      load(files.transformed, { collection: 'other', only: 'frontmatter' }, 'mdx'),
    ).rejects.toThrow(/schema changed "icon"/);
  } finally {
    await fs.rm(dir, { recursive: true });
  }
});

test('concurrent runs of a module share a run only for the same code', async () => {
  let runs = 0;
  const core = {
    async evaluate(_file: string, { code }: { code?: string }) {
      runs++;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { exports: { code }, inputs: [] };
    },
  } as unknown as Core;
  const run = (code: string) => runModule(core, '/virtual/page.mdx', code, () => undefined);

  const results = await Promise.all([run('a'), run('b'), run('b')]);
  expect(results.map((exports) => exports.code)).toEqual(['a', 'b', 'b']);
  expect(runs).toBe(2);
});

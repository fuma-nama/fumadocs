import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, test } from 'vitest';
import { createElement, isValidElement, type FC } from 'react';
import { z } from 'zod';
import type { VFile } from 'vfile';
import { loader } from 'fumadocs-core/source';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { applyMdxPreset } from '@/config';
import { createCore, type Core, type Evaluator } from '@/core';
import { createRolldownEvaluator } from '@/rolldown/evaluate';
import { createMdxLoader } from '@/loaders/mdx';
import { buildMDX } from '@/loaders/mdx/build';
import { createMetaLoader } from '@/loaders/meta';
import type { DocCollectionItem, MacroCollector } from '@/macro/eval';
import { doc, docAsync, docsAsync } from '@/runtime/macro';
import remarkMath from 'remark-math';

/** a core whose content files compile with `collection` */
async function coreOf(dir: string, collection: Omit<DocCollectionItem, 'name' | 'cwd'>) {
  let runs = 0;
  const evaluate = createRolldownEvaluator(dir);
  const core = createCore({
    environment: 'vite',
    outDir: dir,
    evaluate: (...args) => (runs++, evaluate(...args)),
  });
  await core.init({ config: {} });
  const item: DocCollectionItem = { name: 'docs', cwd: dir, ...collection };
  core.macro = {
    resolve: async () => item,
  } as never as MacroCollector;
  return { core, runs: () => runs };
}

async function load(core: Core, filePath: string, query: Record<string, string> = {}) {
  const out = await createMdxLoader({ getCore: async () => core }).load({
    filePath,
    query: { macro_id: 'docs', ...query },
    getSource: () => fs.readFile(filePath, 'utf-8'),
    development: false,
    compiler: { addDependency() {} },
  });
  return out!.code;
}

async function loadMeta(filePath: string) {
  const out = await createMetaLoader().load({
    filePath,
    query: { macro_id: 'docs' },
    getSource: () => fs.readFile(filePath, 'utf-8'),
    development: false,
    compiler: { addDependency() {} },
  });
  return out!.code;
}

/** run the output of a file where the file is, like the bundler */
async function run(evaluate: Evaluator, filePath: string, code: string) {
  const out = `${filePath}.out.mjs`;
  await fs.writeFile(out, code);
  try {
    return (await evaluate(out)) as Record<string, any>;
  } finally {
    await fs.rm(out);
  }
}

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

  // the compiler of a collection parses its pages with the syntax of its plugins
  const mdxOptions = applyMdxPreset({ remarkPlugins: [remarkMath] });
  const { core, runs } = await coreOf(dir, { dir, mdxOptions, postprocess: {} });
  const evaluate = createRolldownEvaluator(dir);
  // the output as compact as JSON
  const compact = (code: string) => code.replace(/\n\s*/g, '').replaceAll('": ', '":');
  const head = async (filePath: string) =>
    (await run(evaluate, filePath, await load(core, filePath, { only: 'frontmatter' })))
      .frontmatter;

  // a dynamic file reads the params of its pages at runtime
  const deploy = await head(files.deploy);
  expect(deploy.title).toBe('Deploy');
  expect(deploy._frontmatterCode({ framework: 'waku' })).toEqual({ description: 'Deploy on Waku' });
  // the page has the same frontmatter
  expect(compact(await load(core, files.deploy))).toContain('_frontmatterCode');
  expect(await head(files.home)).toEqual({ title: 'Home' });
  // the other statements of its block stay in the page
  expect(await load(core, files.home)).toMatch(/name = ['"]Home/);
  expect(await load(core, files.math, { only: 'frontmatter' })).toContain('props.title ?? "Math"');
  expect((await head(files.named))._frontmatterCode({ framework: 'next' })).toEqual({
    title: 'Next.js',
  });

  // Sätteri parses them with the features of the collection
  const satteri = await coreOf(dir, {
    dir,
    compiler: 'satteri',
    satteriOptions: { features: { math: true } },
    postprocess: {},
  });
  expect(await load(satteri.core, files.math, { only: 'frontmatter' })).toContain(
    'props.title ?? "Math"',
  );
  expect(compact(await load(satteri.core, files.deploy))).toContain('_frontmatterCode');

  // the build runs no content code, a meta file in code is a module of the app
  const metaModule = await run(evaluate, metaFile, await loadMeta(metaFile));
  expect(metaModule.staticParams).toEqual([{ framework: 'next' }, { framework: 'waku' }]);
  expect(runs() + satteri.runs()).toBe(0);

  // the runtime validates the data of each page and folder
  const collection = (
    heads: Record<string, unknown>,
    metas: Record<string, unknown> = { '[framework]/meta.ts': metaModule },
  ) =>
    docsAsync({
      base: 'content',
      docs: {
        head: heads,
        body: Object.fromEntries(Object.keys(heads).map((k) => [k, async () => ({})])),
        schema: pageSchema,
      },
      meta: { entries: metas, schema: metaSchema },
    });
  const source = loader(
    (await collection({ '[framework]/deploy.mdx': { frontmatter: deploy } })).toFumadocsSource(),
    {
      baseUrl: '/',
    },
  );
  expect(source.getPageTree().children.map((node) => node.name)).toEqual(['Next.js', 'Waku']);
  expect(source.getPage(['waku', 'deploy'])?.data).toMatchObject({
    title: 'Deploy',
    description: 'Deploy on Waku',
  });

  await expect(
    collection({ 'invalid.mdx': { frontmatter: await head(files.invalid) } }),
  ).rejects.toThrow(/invalid frontmatter in content\/invalid\.mdx:\n- title/);
  const badFile = path.join(dir, 'bad/meta.ts');
  await fs.mkdir(path.dirname(badFile));
  await fs.writeFile(badFile, 'export default { pages: 1 };');
  await expect(
    collection({}, { 'bad/meta.ts': await run(evaluate, badFile, await loadMeta(badFile)) }),
  ).rejects.toThrow(/invalid data in content\/bad\/meta\.ts:\n- pages/);

  await fs.rm(dir, { recursive: true });
});

test('the outputs of a collection with its own options read the props', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'page-code-'));
  const file = path.join(dir, 'index.mdx');
  await fs.writeFile(file, '---\ntitle: Home\n---\n\n## Hello {props.name}\n\n[Link](/a)\n');
  const postprocess = { extractLinkReferences: true, includeProcessedMarkdown: true };

  for (const options of [{ mdxOptions: applyMdxPreset() }, { compiler: 'satteri' as const }]) {
    const { core } = await coreOf(dir, { dir, postprocess, ...options });
    const code = await load(core, file);
    for (const name of ['toc', 'structuredData', 'extractedReferences'])
      expect(code).toMatch(new RegExp(`(const|let) ${name} = \\(?props\\)? =>`));
    expect(code).toContain('function _markdown(props)');
    expect(code).toContain('_headingIds');
  }
});

test.each(['mdx', 'satteri'] as const)(
  '%s extracts reference-style links in order',
  async (compiler) => {
    const dir = await fs.mkdtemp(path.join(import.meta.dirname, '.references-'));
    const file = path.join(dir, 'index.mdx');
    try {
      await fs.writeFile(
        file,
        `[Full][A   REF] and [Inline](/inline).

<show when={props.visible}>

[Collapsed][] and [Shortcut].

</show>

> [a ref]: /first

- [collapsed]: /collapsed

[A REF]: /duplicate
[shortcut]: /shortcut
[unused]: /unused
`,
      );
      const { core } = await coreOf(dir, {
        dir,
        ...(compiler === 'satteri' ? { compiler } : { mdxOptions: applyMdxPreset() }),
        postprocess: { extractLinkReferences: true },
      });
      const { extractedReferences } = await run(
        createRolldownEvaluator(dir),
        file,
        await load(core, file),
      );
      expect([
        extractedReferences({ visible: false }),
        extractedReferences({ visible: true }),
      ]).toEqual([
        [{ href: '/first' }, { href: '/inline' }],
        [{ href: '/first' }, { href: '/inline' }, { href: '/collapsed' }, { href: '/shortcut' }],
      ]);
    } finally {
      await fs.rm(dir, { recursive: true });
    }
  },
);

test('a compile of the previous config is not cached after the config changes', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'page-code-'));
  const file = path.join(dir, 'index.mdx');
  await fs.writeFile(file, '---\ntitle: Home\n---\n\nHello\n');
  // older than the compile, so its output is cached
  await fs.utimes(file, new Date(0), new Date(0));
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const running = new Promise<void>((resolve) => (started = resolve));
  const plugin =
    (marker: string, wait?: Promise<void>) => () => async (tree: { children: unknown[] }) => {
      if (wait) {
        started();
        await wait;
      }
      tree.children.push({ type: 'text', value: marker });
    };
  const core = createCore({ environment: 'vite', outDir: dir });
  await core.init({ config: { mdxOptions: { remarkPlugins: [plugin('previous', gate)] } } });
  const mdx = createMdxLoader({ getCore: async () => core });
  const load = async () =>
    (await mdx.load({
      filePath: file,
      query: {},
      getSource: () => fs.readFile(file, 'utf-8'),
      development: false,
      compiler: { addDependency() {} },
    }))!.code;

  // the config changes while a page compiles
  const pending = load();
  await running;
  await core.init({ config: { mdxOptions: { remarkPlugins: [plugin('next')] } } });
  release();
  expect(await pending).toContain('previous');
  expect(await load()).toContain('next');

  // a collection is a new object when its module runs again, with the same name
  const compile = async (marker: string) =>
    (
      await buildMDX(
        core,
        {
          name: 'docs',
          cwd: dir,
          dir,
          postprocess: {},
          mdxOptions: applyMdxPreset({ remarkPlugins: [plugin(marker)] }),
        },
        { filePath: file, source: 'Hello', isDevelopment: true },
      )
    ).code;
  expect(await compile('before')).toContain('before');
  expect(await compile('after')).toContain('after');
});

test('a virtual module of a Vite plugin compiles', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'page-code-'));
  const core = createCore({ environment: 'vite', outDir: dir });
  await core.init({ config: {} });
  const files: string[] = [];
  const out = await createMdxLoader({ getCore: async () => core }).load({
    filePath: '\0virtual:page.mdx',
    query: {},
    getSource: () => 'Hello',
    development: false,
    compiler: { addDependency: (file) => files.push(file) },
  });
  expect(out?.code).toContain('Hello');
  expect(files).toEqual(['\0virtual:page.mdx']);
  await fs.rm(dir, { recursive: true });
});

test('a page of the build cache reports the files it read', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'page-code-'));
  const file = path.join(dir, 'index.mdx');
  const partial = path.join(dir, 'partial.md');
  await fs.writeFile(file, 'Hello');
  const plugin = (marker: string) => () => (tree: { children: unknown[] }, vfile: VFile) => {
    vfile.data._compiler?.addDependency(partial);
    tree.children.push({ type: 'text', value: marker });
  };
  // a process has its own core
  const load = async (marker: string) => {
    const core = createCore({ environment: 'webpack', outDir: dir });
    await core.init({
      config: {
        experimentalBuildCache: path.join(dir, 'cache'),
        mdxOptions: { remarkPlugins: [plugin(marker)] },
      },
    });
    const files: string[] = [];
    const out = await createMdxLoader({ getCore: async () => core }).load({
      filePath: file,
      query: {},
      getSource: () => fs.readFile(file, 'utf-8'),
      development: false,
      compiler: { addDependency: (dependency) => files.push(dependency) },
    });
    return { out, files };
  };

  const first = await load('first');
  expect(first.out?.code).toContain('first');
  expect(first.files).toEqual([file, partial]);
  expect(await load('second')).toEqual(first);

  await fs.writeFile(file, 'Hello again');
  expect((await load('third')).out?.code).toContain('third');
  await fs.rm(dir, { recursive: true });
});

test('page props render the content and outputs of a page', async () => {
  const { asMarkdown, jsxComponents } = await import('fumadocs-core/server');
  type Props = { framework: string; name?: string; components?: Record<string, FC> };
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
  const docs = await doc({ base: '', entries: { [file]: compiled } });
  const lazy = await docAsync({
    base: '',
    head: { [file]: { frontmatter } },
    body: { [file]: async () => compiled },
  });
  function ProductName() {
    asMarkdown();
    return 'Fumadocs';
  }
  const source = loader(docs.toFumadocsSource(), { baseUrl: '/' });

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
  const lazyPage = loader(lazy.toFumadocsSource(), { baseUrl: '/' }).getPage(['next'], {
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
});

test('values in code that are not data', async () => {
  // in the package, so the output resolves React
  const dir = await fs.mkdtemp(path.join(import.meta.dirname, '.code-values-'));
  await fs.mkdir(path.join(dir, '[framework]'));
  await fs.mkdir(path.join(dir, 'folder'));
  await fs.writeFile(
    path.join(dir, 'icon.tsx'),
    'export function Icon({ name }: { name?: string }) { return name ?? null; }',
  );
  const files = {
    home: path.join(dir, 'index.mdx'),
    data: path.join(dir, 'data.mdx'),
    page: path.join(dir, '[framework]/page.mdx'),
    meta: path.join(dir, '[framework]/meta.tsx'),
    folder: path.join(dir, 'folder/meta.tsx'),
  };
  await fs.writeFile(
    files.home,
    `---\ntitle: Home\n---\n\nimport { Icon } from './icon';\nexport const frontmatter = { icon: <Icon />, description: 'Hi' };\n\n# Hello\n`,
  );
  await fs.writeFile(files.data, '---\ntitle: Data\ndate: 1970-01-01T00:00:00Z\n---\n');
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
    `import { Icon } from '../icon';\nexport default ({ title: 'Folder', icon: <Icon name="folder" /> });`,
  );

  const evaluate = createRolldownEvaluator(dir);
  const mdx = await coreOf(dir, { dir, postprocess: {} });
  const satteri = await coreOf(dir, { dir, compiler: 'satteri', postprocess: {} });
  const page = async (filePath: string, core = mdx.core, only?: 'frontmatter') =>
    run(evaluate, filePath, await load(core, filePath, only ? { only } : {}));
  const name = (icon: unknown) => (icon as { props: { name?: string } }).props.name;

  try {
    // the output reads the values from the YAML and the code
    for (const { frontmatter } of [
      await page(files.home, mdx.core, 'frontmatter'),
      await page(files.home),
      await page(files.home, satteri.core),
    ]) {
      expect(frontmatter).toMatchObject({ title: 'Home', description: 'Hi' });
      expect(isValidElement(frontmatter.icon)).toBe(true);
    }

    // the schema transforms them, values in code included
    const data = await doc({
      base: '',
      entries: {
        'data.mdx': await page(files.data),
        'index.mdx': await page(files.home),
      },
      schema: pageSchema.extend({
        date: z.coerce.date().optional(),
        icon: z
          .custom()
          .transform((icon) => [icon])
          .optional(),
      }),
    });
    const entry = (path: string) => data.get(path) as Record<string, any>;
    expect(entry('data.mdx').date).toEqual(new Date(0));
    expect(isValidElement(entry('index.mdx').icon[0])).toBe(true);

    const collection = await docsAsync({
      base: '',
      docs: {
        head: { '[framework]/page.mdx': await page(files.page, mdx.core, 'frontmatter') },
        body: { '[framework]/page.mdx': async () => ({}) as never },
        schema: pageSchema,
      },
      meta: {
        entries: {
          '[framework]/meta.tsx': await run(evaluate, files.meta, await loadMeta(files.meta)),
          'folder/meta.tsx': await run(evaluate, files.folder, await loadMeta(files.folder)),
        },
        schema: metaSchema,
      },
    });
    const source = loader(collection.toFumadocsSource(), { baseUrl: '/' });
    const nodes = source.getPageTree().children as { name: string; icon: unknown }[];
    expect(nodes.map((node) => node.name)).toEqual(['Folder', 'next', 'waku']);
    expect(name(nodes[0].icon)).toBe('folder');
    // the values in code of one params don't replace the data of the others
    expect(nodes[1].icon).toBe('Rocket');
    expect(name(nodes[2].icon)).toBe('waku');
    const next = source.getPage(['next', 'page'])!.data;
    expect(next.title).toBe('Page');
    expect(name(next.icon)).toBe('next');
    expect(source.getPage(['waku', 'page'])!.data.icon).toBe('Book');
  } finally {
    await fs.rm(dir, { recursive: true });
  }
});

test('a run reads the modules whose values Rolldown inlines', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'page-code-'));
  const entry = path.join(dir, 'entry.ts');
  await fs.writeFile(path.join(dir, 'value.ts'), 'export const value = 1;');
  await fs.writeFile(entry, "import { value } from './value';\nexport const data = { value };");

  const inputs: string[] = [];
  const exports = await createRolldownEvaluator(dir)(entry, {
    compiler: { addDependency: (file) => inputs.push(file) },
  });
  expect(exports.data).toEqual({ value: 1 });
  expect(inputs).toContain(path.join(await fs.realpath(dir), 'value.ts'));
  await fs.rm(dir, { recursive: true });
});

test('a page outside the Vite root resolves the imports of its compiled code from the app', async () => {
  // the app resolves React from the package, no folder above the page has `node_modules`
  const root = await fs.mkdtemp(path.join(import.meta.dirname, '.vite-root-'));
  const content = await fs.mkdtemp(path.join(os.tmpdir(), 'page-code-'));
  const page = path.join(content, 'index.md');
  await fs.writeFile(page, '# Hello\n');
  const { build } = await import('vite');
  const { default: mdx } = await import('@/vite');
  try {
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [mdx()],
      build: { ssr: page, write: false },
    });
  } finally {
    await fs.rm(root, { recursive: true });
    await fs.rm(content, { recursive: true });
  }
});

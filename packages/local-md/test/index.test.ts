import { expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { executorNative } from '@/js/executor-native';
import { CompileResult, createMarkdownCompiler } from '@/md/compiler';
import { fromAst, fromJS } from '@/md/renderer';
import { localMd } from '@/index';
import type { TOCItemType } from 'fumadocs-core/toc';
import { loader } from 'fumadocs-core/source';
import type { StandardSchemaV1 } from '@standard-schema/spec';

const cwd = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(cwd, 'fixtures');

async function readFixture(name: string) {
  const filePath = path.join(fixturesDir, name);
  const content = await fs.readFile(filePath, 'utf8');
  return { filePath, content };
}

function serializeToc(toc: TOCItemType[] | undefined) {
  if (!toc?.length) return [];
  return toc.map((item) => ({
    url: item.url,
    depth: item.depth,
    _step: item._step,
    titleHtml: renderToStaticMarkup(item.title),
  }));
}

function getRenderer(result: CompileResult) {
  if (result.type === 'ast')
    return fromAst({
      filePath: result.file.path,
      tree: result.tree,
      rehypeToc: result.file.data.rehypeToc,
      structuredData: result.file.data.structuredData,
    });

  return fromJS({
    filePath: result.file.path,
    code: result.code,
    structuredData: result.file.data.structuredData,
  });
}

function getRendererNative(result: CompileResult) {
  if (result.type === 'ast')
    return fromAst({
      filePath: result.file.path,
      tree: result.tree,
      rehypeToc: result.file.data.rehypeToc,
      structuredData: result.file.data.structuredData,
      executor: executorNative,
    });

  return fromJS({
    filePath: result.file.path,
    code: result.code,
    baseUrl: pathToFileURL(result.file.path).href,
    structuredData: result.file.data.structuredData,
  });
}

const cases = [
  { name: 'simple', file: 'simple.md' },
  { name: 'rich', file: 'rich.md' },
  { name: 'expressions', file: 'expressions.mdx' },
  { name: 'jsx', file: 'jsx.mdx' },
] as const;

for (const { name, file } of cases) {
  test(`compiler: ${name}`, async () => {
    const { filePath, content } = await readFixture(file);
    const compiler = createMarkdownCompiler();
    const out = await compiler.compile({ path: filePath, value: content });

    const payload =
      out.type === 'ast'
        ? {
            tree: out.tree,
            data: out.file.data,
          }
        : {
            code: out.code,
            data: out.file.data,
          };

    await expect(JSON.stringify(payload, null, 2)).toMatchFileSnapshot(
      path.join(fixturesDir, `${name}.compiler.json`),
    );
  });

  test(`renderer: ${name}`, async () => {
    const { filePath, content } = await readFixture(file);
    const compiler = createMarkdownCompiler();
    const compiled = await compiler.compile({
      path: filePath,
      value: content,
    });
    const renderer = getRenderer(compiled);
    const { body, toc } = await renderer.render();
    const payload = {
      structuredData: renderer.structuredData,
      bodyHtml: renderToStaticMarkup(body),
      toc: serializeToc(toc),
    };

    await expect(JSON.stringify(payload, null, 2)).toMatchFileSnapshot(
      path.join(fixturesDir, `${name}.renderer.json`),
    );
  });

  test(`renderer (native): ${name}`, async () => {
    const { filePath, content } = await readFixture(file);
    const compiler = createMarkdownCompiler();
    const compiled = await compiler.compile({
      path: filePath,
      value: content,
    });
    const renderer = getRendererNative(compiled);

    const { body, toc } = await renderer.render();
    const payload = {
      structuredData: renderer.structuredData,
      bodyHtml: renderToStaticMarkup(body),
      toc: serializeToc(toc),
    };

    await expect(JSON.stringify(payload, null, 2)).toMatchFileSnapshot(
      path.join(fixturesDir, `${name}.renderer.native.json`),
    );
  });
}

test('fromJS: a user context does not displace the jsx runtime', async () => {
  const { filePath, content } = await readFixture('jsx.mdx');
  const compiled = await createMarkdownCompiler().compile({ path: filePath, value: content });
  if (compiled.type !== 'js') throw new Error('expected a js result');

  const renderer = fromJS({
    code: compiled.code,
    filePath: compiled.file.path,
    baseUrl: pathToFileURL(compiled.file.path).href,
  });
  const expected = renderToStaticMarkup((await renderer.render()).body);

  // `function-body` output reads its runtime from `arguments[0]`, so extra
  // context keys — including one named `opts` — must not shift it out of place
  for (const context of [{ myVar: 1 }, { a: 1, b: 2 }, { opts: 'not the runtime' }]) {
    expect(renderToStaticMarkup((await renderer.render(undefined, context)).body)).toBe(expected);
    expect(renderToStaticMarkup(renderer.renderSync(undefined, context).body)).toBe(expected);
  }
});

test('fromJS: IDs of headings read the props, without imports', async () => {
  const compiled = await createMarkdownCompiler().compile({
    path: '/page.mdx',
    value: '## Setup on {props.framework}',
  });
  if (compiled.type !== 'js') throw new Error('expected a js result');

  const renderer = fromJS({
    code: compiled.code,
    filePath: '/page.mdx',
    baseUrl: 'file:///page.mdx',
    props: { framework: 'Next.js' },
  });
  const { body, toc } = renderer.renderSync();
  expect(renderToStaticMarkup(body)).toBe('<h2 id="setup-on-nextjs">Setup on Next.js</h2>');
  expect(toc.map((item) => item.url)).toEqual(['#setup-on-nextjs']);
});

test('load() compiles each page only once', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'local-md-cache-'));

  try {
    await fs.writeFile(path.join(dir, 'a.md'), '---\ntitle: A\n---\n\n# A\n\ntext\n');

    let compiles = 0;
    const source = await localMd({
      dir,
      mdOptions: { remarkPlugins: [() => () => void compiles++] },
    }).staticSource();

    const page = source.files.find((file) => file.type === 'page');
    if (page?.type !== 'page') throw new Error('expected a page');

    await page.data.load();
    await page.data.load();
    expect(compiles).toBe(1);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('includes files and recompiles a page when they change', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'local-md-include-'));

  try {
    const dir = path.join(root, 'docs');
    const partial = path.join(root, 'partial.md');
    await fs.mkdir(dir);
    // an expression in MDX, text in Markdown
    await fs.writeFile(partial, 'version one {braces}\n');
    await fs.writeFile(
      path.join(dir, 'page.mdx'),
      '---\ntitle: Page\n---\n\n<include>../partial.md</include>\n',
    );

    const docs = localMd({ dir });
    const dependencies: string[] = [];
    docs.onDependency((file) => dependencies.push(file));
    const render = async () => {
      const page = (await docs.staticSource()).files.find((file) => file.type === 'page');
      if (page?.type !== 'page') throw new Error('expected a page');
      return renderToStaticMarkup((await (await page.data.load()).render()).body);
    };

    expect(await render()).toContain('version one {braces}');
    expect(dependencies).toEqual([partial]);

    await fs.writeFile(partial, 'version two\n');
    expect(docs.invalidateFile(partial)).toBe(true);
    expect(await render()).toContain('version two');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('the frontmatter and meta files in code', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'local-md-code-'));

  try {
    await fs.mkdir(path.join(dir, '[framework]'));
    await fs.writeFile(
      path.join(dir, '[framework]/meta.ts'),
      `export const staticParams = [{ framework: 'next' }, { framework: 'waku' }];
export default ({ framework }: { framework: string }) => ({ title: \`Framework \${framework}\` });`,
    );
    await fs.writeFile(
      path.join(dir, '[framework]/deploy.mdx'),
      '---\ntitle: Deploy\n---\n\nexport const frontmatter = { description: `Deploy on ${props.framework}` };\n\n## {props.version} on {props.framework}\n',
    );
    await fs.writeFile(path.join(dir, '[framework]/plain.mdx'), '---\ntitle: Plain\n---\n');
    await fs.writeFile(
      path.join(dir, 'index.mdx'),
      // fields of the schema can be in code only
      'export const frontmatter = { title: "Welcome" };\n',
    );

    await fs.writeFile(
      path.join(dir, '[framework]/waku.mdx'),
      // only runs for the params of the page, its title is only in code
      '---\nstaticParams:\n  - framework: waku\n---\n\nexport const frontmatter = { title: { waku: "Waku" }[props.framework].toUpperCase() };\n',
    );

    const source = loader(await localMd({ dir }).staticSource(), { baseUrl: '/' });
    expect(source.getPage([])?.data.title).toBe('Welcome');
    expect(source.getPage(['waku', 'deploy'])?.data.description).toBe('Deploy on waku');
    expect(source.getPageTree().children.map((node) => node.name)).toContain('Framework waku');
    expect(source.getPage(['waku', 'waku'])?.data.title).toBe('WAKU');
    expect(source.getPage(['next', 'waku'])).toBeUndefined();
    // the page of each params has its own frontmatter
    expect(source.getPage(['next', 'plain'])!.data.frontmatter).not.toBe(
      source.getPage(['waku', 'plain'])!.data.frontmatter,
    );

    // custom props bind the content and outputs of the page, with its params
    const custom = source.getPage(['waku', 'deploy'], { props: { version: 'v2' } })!;
    expect(custom.data.description).toBe('Deploy on waku');
    const rendered = await (await custom.data.load()).render();
    expect(serializeToc(rendered.toc)).toEqual([
      { url: '#v2-on-waku', depth: 2, _step: undefined, titleHtml: 'v2 on waku' },
    ]);
    expect(renderToStaticMarkup(rendered.body)).toBe('<h2 id="v2-on-waku">v2 on waku</h2>');
    expect((await custom.data.structuredData()).headings).toEqual([
      { id: 'v2-on-waku', content: 'v2 on waku' },
    ]);

    // the schema validates the YAML of each params once
    const exclaim: StandardSchemaV1<unknown, Record<string, unknown>> = {
      '~standard': {
        version: 1,
        vendor: 'test',
        validate: (value) => {
          const data = value as Record<string, unknown>;
          return { value: { ...data, title: `${data.title}!` } };
        },
      },
    };
    const transformed = loader(
      await localMd({
        dir,
        frontmatterSchema: exclaim,
        metaSchema: exclaim,
      }).staticSource(),
      {
        baseUrl: '/',
      },
    );
    expect(transformed.getPage(['waku', 'deploy'])?.data.title).toBe('Deploy!');
    // the meta schema validates the data of a meta file in code at each params
    expect(transformed.getPageTree().children.map((node) => node.name)).toContain(
      'Framework waku!',
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

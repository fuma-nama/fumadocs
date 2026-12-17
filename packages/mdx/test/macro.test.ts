import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, expectTypeOf, test } from 'vitest';
import {
  transformMacroConfigModule,
  transformMacroModule,
  MacroTransformError,
} from '@/macro/transform';
import { MacroCollector, type DocCollectionItem } from '@/macro/eval';
import { createRolldownEvaluator } from '@/rolldown/evaluate';
import { createMacroMatcher, MacroModuleId, resolveMacroOptions } from '@/macro/options';
import { macroFilter } from '@/bun';
import { docs as macroDocs, docsAsync as macroDocsAsync } from '@/runtime/macro';
import * as browserRuntime from '@/runtime/macro.browser';
import { loader } from 'fumadocs-core/source';
import { createMdxLoader } from '@/loaders/mdx';
import { createCore } from '@/core';
import type * as fixture from './fixtures/macro/source';
import type { ExtractedReference } from '@/loaders/mdx/remark-postprocess';
import type { ReactElement } from 'react';
import type { MDXContent } from 'mdx/types';

const baseDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(baseDir, '..');
const sourceFile = path.join(baseDir, 'fixtures/macro/source.ts');
const consumerFile = path.join(baseDir, 'fixtures/macro/consumer.ts');
const outDir = path.join(baseDir, 'fixtures/macro/.out');

afterAll(async () => {
  await fs.rm(outDir, { recursive: true, force: true });
});

describe('transform', () => {
  test('vite target', async () => {
    const result = await transformMacroModule({
      code: await fs.readFile(sourceFile, 'utf-8'),
      file: sourceFile,
      root,
      target: 'vite',
    });

    expect(result).not.toBeNull();
    expect(result!.dirs).toEqual([
      path.join(root, 'test/fixtures/generate-index-docs'),
      path.join(root, 'test/fixtures/generate-index'),
      path.join(root, 'test/fixtures/generate-index'),
    ]);
    await expect(result!.code).toMatchFileSnapshot('./fixtures/macro-vite.output.ts');
  });

  test('import target', async () => {
    const result = await transformMacroModule({
      code: await fs.readFile(sourceFile, 'utf-8'),
      file: sourceFile,
      root,
      target: 'import',
    });

    expect(result).not.toBeNull();
    await expect(result!.code).toMatchFileSnapshot('./fixtures/macro-import.output.ts');
  });

  test('browser target', async () => {
    const result = await transformMacroModule({
      code: await fs.readFile(sourceFile, 'utf-8'),
      file: sourceFile,
      root,
      target: 'vite',
      browser: true,
    });

    // the content files, nothing the server API reads
    expect(result!.code).not.toContain('only=frontmatter');
    expect(result!.code).not.toContain('schema');
    expect(result!.code).not.toContain('await ');
    await expect(result!.code).toMatchFileSnapshot('./fixtures/macro-browser.output.ts');
  });

  test('glob imports keep the extensions of files, Node.js resolves none', async () => {
    const dir = path.join(outDir, randomUUID());
    await fs.mkdir(path.join(dir, 'content'), { recursive: true });
    await fs.writeFile(path.join(dir, 'content/meta.ts'), 'export default {};');
    const result = await transformMacroModule({
      code: `import { defineDocs } from 'fumadocs-mdx/macro';
export const docs = defineDocs({ dir: 'content' });`,
      file: path.join(dir, 'source.ts'),
      root: dir,
      target: 'import',
    });

    expect(result!.code).toContain('"./content/meta.ts?macro_id=');
  });

  test('`!` patterns of files exclude content', async () => {
    const code = `import { defineCollections } from 'fumadocs-mdx/macro';
const blog = defineCollections({ type: 'doc', dir: 'content/blog', files: ['**/*.mdx', '!drafts/**'] });`;
    const file = path.join(root, 'lib/source.ts');

    const vite = await transformMacroModule({ code, file, root, target: 'vite' });
    expect(vite!.code).toContain('["./**/*.mdx","!./drafts/**"]');
  });

  test('static macro options accept TypeScript assertions on literals', async () => {
    const result = await transformMacroModule({
      code: `import { defineDocs } from 'fumadocs-mdx/macro';
export const docs = defineDocs({
  dir: 'content/docs' as const,
  docs: { async: true satisfies boolean, files: ['**/*.mdx'] as string[] },
});`,
      file: sourceFile,
      root,
      target: 'vite',
    });

    expect(result?.dirs).toEqual([path.join(root, 'content/docs')]);
    expect(result?.code).toContain('"./**/*.mdx"');

    await expect(
      transformMacroModule({
        code: `import { defineDocs } from 'fumadocs-mdx/macro';
const directory = 'content/docs';
export const docs = defineDocs({ dir: directory as string });`,
        file: sourceFile,
        root,
        target: 'vite',
      }),
    ).rejects.toThrow('the `dir` option of a macro must be a string literal');
  });

  test('config target keeps modules without the macro API, like JSON', () => {
    const result = transformMacroConfigModule({
      code: '{ "name": "demo" }',
      file: path.join(root, 'data.json'),
      cfg: 'data.json',
      registerKey: 'fumadocs-mdx:test',
    });

    expect(result).toBeNull();
  });

  test('config target retains only macro dependencies', async () => {
    const result = await transformMacroConfigModule({
      code: await fs.readFile(consumerFile, 'utf-8'),
      file: consumerFile,
      cfg: path.relative(root, consumerFile),
      registerKey: 'fumadocs-mdx:test',
    });

    expect(result).toContain('function createOptions(');
    expect(result).not.toContain('docs.toFumadocsSource()');
    expect(result).not.toContain('must not run during config evaluation');
    expect(result).not.toContain('fumadocs-mdx/macro');
  });

  test('config target follows resolved symbols through shadowing', async () => {
    const result = await transformMacroConfigModule({
      code: `import { defineDocs } from 'fumadocs-mdx/macro';
function createOptions(defineDocs: () => unknown) {
  defineDocs();
  return {};
}
export const docs = defineDocs({
  docs: { mdxOptions: () => createOptions(() => undefined) },
});`,
      file: sourceFile,
      cfg: path.relative(root, sourceFile),
      registerKey: 'fumadocs-mdx:test',
    });

    expect(result).toContain('function createOptions(');
  });

  test('config target retains enums and namespaces, not imports used as types', async () => {
    const result = await transformMacroConfigModule({
      code: `import { defineDocs } from 'fumadocs-mdx/macro';
import { Options } from 'types';
enum Format { Mdx = 'mdx' }
namespace Shared { export const schema = {} }
const options: Options = { schema: Shared.schema, format: Format.Mdx };
export const docs = defineDocs({ docs: options });
export type DefineDocs = typeof defineDocs;`,
      file: sourceFile,
      cfg: path.relative(root, sourceFile),
      registerKey: 'fumadocs-mdx:test',
    });

    expect(result).toContain('enum Format');
    expect(result).toContain('namespace Shared');
    expect(result).toContain('const options');
    expect(result).not.toContain(`from 'types'`);
  });

  test('ignore modules without macros', async () => {
    await expect(
      transformMacroModule({
        code: `export const test = 'hello world';`,
        file: sourceFile,
        root,
        target: 'vite',
      }),
    ).resolves.toBeNull();
  });

  test('options that do not shape the emitted imports may be dynamic', async () => {
    const result = await transformMacroModule({
      code: `import { defineDocs } from 'fumadocs-mdx/macro';
const enabled = process.env.CI === '1';
export const docs = defineDocs({
  dir: 'test/fixtures/generate-index-docs',
  docs: { lastModified: enabled, postprocess: { extractLinkReferences: enabled } },
});`,
      file: sourceFile,
      root,
      target: 'import',
    });

    // they are read off the collection at compile time, not baked into the emitted call
    expect(result!.code).not.toContain('passthroughs');
  });

  test('schemas are forwarded as written, methods and getters too', async () => {
    const result = await transformMacroModule({
      code: `import { defineDocs } from 'fumadocs-mdx/macro';
const schema = z.object({});
export const docs = defineDocs({
  dir: 'test/fixtures/generate-index-docs',
  docs: { schema({ path }) { return schema; } },
  meta: { get schema() { return schema; } },
});`,
      file: sourceFile,
      root,
      target: 'import',
    });

    expect(result!.code).toContain('schema({ path }) { return schema; }');
    expect(result!.code).toContain('get schema() { return schema; }');
    expect(result!.code).not.toContain('fumadocs-core/source/schema');
  });

  test('reject non-static options', async () => {
    for (const code of [
      `const dir = 'content/docs';\nexport const docs = defineDocs({ dir });`,
      `const options = { async: true };\nexport const docs = defineDocs({ docs: { ...options, schema: undefined } });`,
      `const options = { schema: z.object({}) };\nexport const docs = defineDocs({ docs: options });`,
      `const options = { dir: 'content/docs' };\nexport const docs = defineDocs(options);`,
    ]) {
      await expect(() =>
        transformMacroModule({
          code: `import { defineDocs } from 'fumadocs-mdx/macro';\n${code}`,
          file: sourceFile,
          root,
          target: 'vite',
        }),
      ).rejects.toThrowError(MacroTransformError);
    }
  });

  test('reject non-top-level calls', async () => {
    await expect(() =>
      transformMacroModule({
        code: `import { defineDocs } from 'fumadocs-mdx/macro';
export function create() {
  return defineDocs({ dir: 'content/docs' });
}`,
        file: sourceFile,
        root,
        target: 'vite',
      }),
    ).rejects.toThrowError(MacroTransformError);
  });

  test('reject calls not assigned to a top-level variable', async () => {
    for (const code of [
      `defineDocs({ dir: 'content/docs' });`,
      `export default defineDocs({ dir: 'content/docs' });`,
    ]) {
      await expect(() =>
        transformMacroModule({
          code: `import { defineDocs } from 'fumadocs-mdx/macro';\n${code}`,
          file: sourceFile,
          root,
          target: 'vite',
        }),
      ).rejects.toThrowError(MacroTransformError);
    }
  });

  test('reject non-const declarations', async () => {
    await expect(() =>
      transformMacroModule({
        code: `import { defineDocs } from 'fumadocs-mdx/macro';
export let docs = defineDocs({ dir: 'content/docs' });`,
        file: sourceFile,
        root,
        target: 'vite',
      }),
    ).rejects.toThrowError(/must be declared with `const`/);
  });

  test('reject destructured collections', async () => {
    await expect(() =>
      transformMacroModule({
        code: `import { defineDocs } from 'fumadocs-mdx/macro';
export const { docs } = defineDocs({ dir: 'content/docs' });`,
        file: sourceFile,
        root,
        target: 'vite',
      }),
    ).rejects.toThrowError(/must be assigned to a plain variable/);
  });
});

describe('options', () => {
  test('`macro: false` disables, a string include is normalised', () => {
    expect(resolveMacroOptions(false)).toBeUndefined();
    expect(resolveMacroOptions({})!.include).toHaveLength(6);
    expect(resolveMacroOptions({ include: '**/source.ts' })!.include).toEqual(['**/source.ts']);
  });

  test('webpack/node matcher covers project files but never node_modules', () => {
    const matcher = createMacroMatcher('/app', resolveMacroOptions(undefined)!);

    for (const file of ['/app/lib/source/index.tsx', '/app/a.js', '/app/deep/nested/mod.mts']) {
      expect(matcher(file), file).toBe(true);
    }

    for (const file of [
      '/app/node_modules/foo/index.js',
      '/app/packages/a/node_modules/b/index.ts',
      '/app/readme.md',
    ]) {
      expect(matcher(file), file).toBe(false);
    }
  });

  test('slash-less include patterns still match at any depth', () => {
    const matcher = createMacroMatcher('/app', resolveMacroOptions({ include: '*.source.ts' })!);

    expect(matcher('/app/lib/deep/x.source.ts')).toBe(true);
    expect(matcher('/app/node_modules/foo/x.source.ts')).toBe(false);
    expect(matcher('/app/lib/other.ts')).toBe(false);
  });

  test('include patterns with a folder match the path relative to root', () => {
    const matcher = createMacroMatcher('/app', resolveMacroOptions({ include: 'lib/**/*.ts' })!);

    expect(matcher('/app/lib/source.ts')).toBe(true);
    expect(matcher('/app/lib/deep/source.ts')).toBe(true);
    expect(matcher('/app/lib/node_modules/foo/index.ts')).toBe(false);
    expect(matcher('/app/src/lib/source.ts')).toBe(false);
    expect(matcher('/app/source.ts')).toBe(false);
  });

  test('modules outside of root match by default, or by their relative path', () => {
    const root = '/repo/apps/web';
    const matchers = [
      createMacroMatcher(root, resolveMacroOptions(undefined)!),
      createMacroMatcher(root, resolveMacroOptions({ include: '../../packages/**/*.ts' })!),
    ];

    for (const matcher of matchers) {
      expect(matcher('/repo/packages/content/src/index.ts')).toBe(true);
      expect(matcher('/repo/packages/content/node_modules/foo/index.ts')).toBe(false);
      // hoisted dependencies
      expect(matcher('/repo/node_modules/foo/index.js')).toBe(false);
    }

    expect(matchers[1]('/repo/apps/web/lib/source.ts')).toBe(false);
  });

  test('bun filter matches modules, never node_modules', () => {
    for (const file of [
      '/app/lib/source.ts',
      '/app/a.tsx',
      '/app/deep/nested/mod.mjs',
      '/packages/content/src/index.ts',
      // the import query used by the bun evaluator must still match
      '/app/lib/source.ts?fd-eval=token',
    ]) {
      expect(macroFilter.test(file), file).toBe(true);
    }

    for (const file of [
      '/app/node_modules/foo/dist/index.js',
      '/app/packages/x/node_modules/foo/index.ts',
      '/app/readme.md',
      '/app/styles.css',
    ]) {
      expect(macroFilter.test(file), file).toBe(false);
    }
  });
});

describe('config evaluation', () => {
  const compiler = { addDependency: () => undefined };
  const collector = new MacroCollector({
    root,
    isDev: false,
    evaluate: createRolldownEvaluator(outDir),
  });
  const cfg = 'test/fixtures/macro/source.ts';

  test('defineDocs collection', async () => {
    const inputs: string[] = [];
    const collection = await collector.resolve(`${cfg}#docs`, {
      addDependency: (file) => inputs.push(file),
    });

    expect(inputs).toContain(sourceFile);
    expect(collection.dir).toBe(path.join(root, 'test/fixtures/generate-index-docs'));
    expect(collection.mdxOptions).toBeDefined();
    // the option survives evaluation, the compiler reads it off the collection
    expect(collection.lastModified).toBe(true);
  });

  test('defineCollections (doc)', async () => {
    const collection = await collector.resolve(`${cfg}#blog`, compiler);

    expect(collection.postprocess.extractLinkReferences).toBe(true);
  });

  test('meta collections compile without their collection', async () => {
    await expect(collector.resolve(`${cfg}#metaOnly`, compiler)).rejects.toThrowError(
      /cannot find macro collection `metaOnly`/,
    );
  });

  test('does not evaluate consumers of macro results', async () => {
    const collection = await collector.resolve('test/fixtures/macro/consumer.ts#docs', compiler);

    if (typeof collection.mdxOptions !== 'function') throw new Error('expected a function');

    await expect(collection.mdxOptions()).resolves.toEqual({ rehypePlugins: [] });
  });

  test('isolates parallel evaluations', async () => {
    const evaluate = createRolldownEvaluator(outDir);

    const counts = await Promise.all(
      Array.from({ length: 8 }, async () => {
        const registerKey = `fumadocs-mdx:test:${randomUUID()}`;
        const key = Symbol.for(registerKey);
        let count = 0;

        (globalThis as Record<symbol, unknown>)[key] = (
          _cfg: string,
          _fn: string,
          _options: unknown,
        ) => {
          count++;
          return {};
        };

        try {
          await evaluate(consumerFile, {
            transform(code, file) {
              if (!code.includes(MacroModuleId)) return null;

              return transformMacroConfigModule({
                code,
                file,
                cfg: path.relative(root, file),
                registerKey,
              });
            },
          });
        } finally {
          delete (globalThis as Record<symbol, unknown>)[key];
        }

        return count;
      }),
    );

    expect(counts).toEqual(Array(8).fill(1));
  });

  test('evaluates a module once for concurrent resolves, and once per change', async () => {
    const name = `.cache-${randomUUID()}.ts`;
    const file = path.join(baseDir, 'fixtures/macro', name);
    const cfg = `test/fixtures/macro/${name}`;
    // a distinct mtime for each version regardless of filesystem timestamp granularity, before the runs that read it
    const write = async (dir: string, ago: number) => {
      await fs.writeFile(
        file,
        `import { defineDocs } from 'fumadocs-mdx/macro';
export const docs = defineDocs({ dir: '${dir}' });
export const other = defineDocs({ dir: '${dir}' });`,
      );
      const time = new Date(Date.now() - ago);
      await fs.utimes(file, time, time);
    };

    await write('test/fixtures/generate-index-docs', 20_000);
    let evaluations = 0;
    const inner = createRolldownEvaluator(outDir);
    const dev = new MacroCollector({
      root,
      isDev: true,
      evaluate: (entry, options) => {
        evaluations++;
        return inner(entry, options);
      },
    });

    const resolveAll = () =>
      Promise.all([
        dev.resolve(`${cfg}#docs`, compiler),
        dev.resolve(`${cfg}#other`, compiler),
        dev.resolve(`${cfg}#docs`, compiler),
        dev.resolve(`${cfg}#other`, compiler),
      ]);

    try {
      const first = await resolveAll();
      expect(evaluations).toBe(1);
      expect(first[0].dir).toBe(path.join(root, 'test/fixtures/generate-index-docs'));

      // cached: an unchanged module is not re-evaluated
      await resolveAll();
      expect(evaluations).toBe(1);

      await write('test/fixtures/generate-index', 10_000);

      // stale: re-evaluated exactly once, not once per concurrent resolve
      const second = await resolveAll();
      expect(evaluations).toBe(2);
      expect(second[0].dir).toBe(path.join(root, 'test/fixtures/generate-index'));
    } finally {
      await fs.rm(file, { force: true });
    }
  });

  test('modules outside of root, like workspace packages', async () => {
    // a workspace package with its own dependency, which has a bundler-only export condition
    const pkg = path.join(outDir, 'workspace/content');
    const dep = path.join(pkg, 'node_modules/dep');
    await fs.mkdir(dep, { recursive: true });
    await fs.writeFile(
      path.join(dep, 'package.json'),
      JSON.stringify({ exports: { module: './bundler.mjs', default: './node.mjs' } }),
    );
    await fs.writeFile(path.join(dep, 'bundler.mjs'), `export default 'bundler';`);
    await fs.writeFile(path.join(dep, 'node.mjs'), `export default 'node';`);
    await fs.writeFile(
      path.join(pkg, 'index.ts'),
      `import { defineDocs } from 'fumadocs-mdx/macro';
import format from 'dep';

export const docs = defineDocs({ dir: 'content/docs', docs: { mdxOptions: { format } } });`,
    );

    const app = path.join(outDir, 'workspace/app');
    const appCollector = new MacroCollector({
      root: app,
      isDev: false,
      evaluate: createRolldownEvaluator(outDir),
    });
    const collection = await appCollector.resolve('../content/index.ts#docs', compiler);

    // `dir` is relative to the app that loads the collection
    expect(collection.dir).toBe(path.join(app, 'content/docs'));
    expect(collection.mdxOptions).toEqual({ format: 'node' });
  });

  test('reject ids without a collection name', async () => {
    await expect(() => collector.resolve(cfg, compiler)).rejects.toThrowError(/invalid macro id/);
  });

  test('reject unknown collection names', async () => {
    await expect(() => collector.resolve(`${cfg}#missing`, compiler)).rejects.toThrowError(
      /cannot find macro collection `missing`/,
    );
  });

  test('compile mdx with macro collection options', async () => {
    const core = createCore({
      environment: 'vite',
      configPath: path.join(root, 'source.config.ts'),
      outDir,
    });
    await core.init({ config: {} });
    core.macro = collector;

    const loader = createMdxLoader({ getCore: async () => core });
    const filePath = path.join(root, 'test/fixtures/generate-index-docs/index.mdx');
    const dependencies: string[] = [];

    const result = await loader.load({
      filePath,
      query: { macro_id: `${cfg}#docs`, only: 'frontmatter' },
      getSource: () => fs.readFile(filePath, 'utf-8'),
      development: false,
      compiler: {
        addDependency: (file) => dependencies.push(file),
      },
    });

    expect(result?.code).toContain('Hello World');
    expect(dependencies).toContain(sourceFile);
  });

  test('exports the git last modified date when the collection opts in', async () => {
    const core = createCore({
      environment: 'vite',
      configPath: path.join(root, 'source.config.ts'),
      outDir,
    });
    await core.init({ config: {} });
    core.macro = collector;

    const loader = createMdxLoader({ getCore: async () => core });
    const filePath = path.join(root, 'test/fixtures/generate-index-docs/index.mdx');

    const result = await loader.load({
      filePath,
      query: { macro_id: `${cfg}#docs` },
      getSource: () => fs.readFile(filePath, 'utf-8'),
      development: false,
      compiler: { addDependency: () => undefined },
    });

    const match = result?.code.match(/export const lastModified = new Date\((\d+)\);/);
    expect(match, 'the page should export lastModified').not.toBeNull();

    // the real commit date of the fixture, not a placeholder
    const expected = await gitTimestamp(filePath);
    expect(Number(match![1])).toBe(expected.getTime());
  });
});

describe('lastModified collection option', () => {
  const filePath = path.join(root, 'test/fixtures/generate-index-docs/index.mdx');

  async function compile(options: Partial<DocCollectionItem>, query: Record<string, string> = {}) {
    const core = createCore({
      environment: 'vite',
      configPath: path.join(root, 'source.config.ts'),
      outDir,
    });
    await core.init({ config: {} });
    const collection: DocCollectionItem = {
      name: 'docs',
      cwd: root,
      dir: path.dirname(filePath),
      postprocess: {},
      ...options,
    };
    core.macro = { resolve: async () => collection } as unknown as MacroCollector;

    const result = await createMdxLoader({ getCore: async () => core }).load({
      filePath,
      query: { macro_id: 'docs', ...query },
      getSource: () => fs.readFile(filePath, 'utf-8'),
      development: false,
      compiler: { addDependency: () => undefined },
    });

    return result?.code ?? '';
  }

  test('is opt-in', async () => {
    expect(await compile({})).not.toContain('lastModified');
  });

  test('is an export of the page, the head of lazy pages too', async () => {
    expect(await compile({ lastModified: true })).toMatch(
      /export const lastModified = new Date\(\d+\);$/,
    );
    const head = await compile({ lastModified: true }, { only: 'frontmatter' });
    expect(head).toMatch(
      /^export const frontmatter = \{.+\};\nexport const lastModified = new Date\(\d+\);$/s,
    );
  });
});

async function gitTimestamp(file: string): Promise<Date> {
  const { x } = await import('tinyexec');
  const out = await x('git', ['log', '-1', '--format=%aI', '--', file], {
    nodeOptions: { cwd: root },
  });
  return new Date(out.stdout.trim());
}

describe('types', () => {
  test('macro results are typed', () => {
    expectTypeOf<typeof fixture.docs>().not.toBeNever();
    expectTypeOf<ReturnType<typeof fixture.docs.getPage>>().toMatchTypeOf<
      { title: string } | undefined
    >();

    // async doc collection exposes lazy entries, with the extra exports typed
    expectTypeOf<typeof fixture.blog>().not.toBeNever();
    const entry = {} as NonNullable<ReturnType<typeof fixture.blog.get>>;
    expectTypeOf(entry.load).returns.resolves.toMatchTypeOf<{
      extractedReferences?: ExtractedReference[];
    }>();
    // client code reads pages from the client of a collection, which has their compiled content
    const page = {} as NonNullable<ReturnType<ReturnType<typeof fixture.docs.client>['getPage']>>;
    expectTypeOf(page.load).returns.resolves.toMatchTypeOf<{ body: MDXContent }>();
    expectTypeOf(page).not.toHaveProperty('title');
    expectTypeOf(page.preload).returns.resolves.toBeVoid();
    expectTypeOf(page.body).toMatchTypeOf<MDXContent>();
    expectTypeOf<ReturnType<typeof fixture.blog.client>['get']>().parameters.toEqualTypeOf<
      [path: string]
    >();

    expectTypeOf<typeof fixture.metaOnly>().not.toBeNever();
    expectTypeOf<ReturnType<typeof fixture.metaOnly.get>>().toMatchTypeOf<
      { pages?: string[] } | undefined
    >();
  });
});

describe('runtime', () => {
  test('docs collection handle', async () => {
    const collection = await macroDocs({
      base: 'content/docs',
      docs: {
        entries: {
          './index.mdx': {
            default: () => null,
            toc: () => [],
            structuredData: () => [],
            frontmatter: { title: 'Hello' },
          },
        },
      },
      meta: { entries: { 'meta.json': { default: { pages: ['index'] } } } },
    });

    expect(collection.docs).toHaveLength(1);
    expect(collection.getPage('index.mdx')).toMatchObject({ title: 'Hello' });
    expect(collection.getPage('missing.mdx')).toBeUndefined();
    expect(collection.getMeta('meta.json')).toMatchObject({ pages: ['index'] });

    // eagerly loaded entries offer `preload()` as a no-op, for compatibility with async collections
    await expect(collection.getPage('index.mdx')!.preload()).resolves.toBeUndefined();
    // a file at a static path has no page at params
    expect(collection.getPage('index.mdx', {})).toBeUndefined();

    const source = collection.toFumadocsSource();
    expect(source.files).toHaveLength(2);
  });

  test('docs collection with `baseDir` and the `dir` parser', async () => {
    const entry = (title: string) => ({
      default: () => null,
      toc: () => [],
      structuredData: () => [],
      frontmatter: { title },
    });
    const collection = await macroDocs({
      base: 'content/docs',
      docs: { entries: { './en/index.mdx': entry('Home'), './cn/index.mdx': entry('Home CN') } },
      meta: { entries: {} },
    });
    const source = loader(collection.toFumadocsSource({ baseDir: 'docs' }), {
      baseUrl: '/',
      i18n: { languages: ['en', 'cn'], defaultLanguage: 'en', parser: 'dir' },
    });

    expect(source.getPages('en').map((page) => page.url)).toEqual(['/en/docs']);
    expect(source.getPages('cn').map((page) => page.url)).toEqual(['/cn/docs']);
  });

  test('async docs collection handle', async () => {
    let loads = 0;
    const compiled = {
      default: () => null,
      toc: () => [],
      structuredData: () => [],
      frontmatter: { title: 'Hello' },
    };

    const collection = await macroDocsAsync({
      base: 'content/docs',
      docs: {
        head: {
          './[version].mdx': {
            frontmatter: { title: 'Hello', staticParams: [{ version: 'v1' }, { version: 'v2' }] },
          },
        },
        body: {
          './[version].mdx': async () => {
            loads++;
            return compiled;
          },
        },
      },
      meta: { entries: {} },
    });

    const page = collection.getPage('[version].mdx')!;
    expect(page).toMatchObject({ title: 'Hello' });

    // memoized, so it can be consumed like `use(page.load())` in render
    expect(page.load()).toBe(page.load());

    await page.preload();
    const element = page.body({}) as ReactElement;
    expect(element.type).toBe(compiled.default);

    const loaded = await page.load();
    expect(loaded.body).toBe(compiled.default);
    expect(loads).toBe(1);

    // the page of some params is created once, so it renders with what was preloaded
    const v1 = collection.getPage('[version].mdx', { version: 'v1' })!;
    expect(collection.getPage('[version].mdx', { version: 'v1' })).toBe(v1);
    const source = loader(collection.toFumadocsSource(), { baseUrl: '/' });
    expect(source.getPage(['v1'])!.data).toBe(v1);
    await v1.preload();
    expect(v1.body({})).toBeTruthy();
    expect(loads).toBe(2);

    // once loaded, it renders without suspending again, with its content loaded once
    const v2 = collection.getPage('[version].mdx', { version: 'v2' })!;
    await v2.load();
    expect(v2.body({})).toBeTruthy();
    await v2.structuredData();
    expect(loads).toBe(3);
  });

  const compiled = {
    default: () => null,
    toc: () => [],
    structuredData: () => [],
    frontmatter: { title: 'Hello' },
  };

  test('client of a collection, on the server and in the browser', async () => {
    let loads = 0;
    const body = {
      './[version].mdx': async () => {
        loads++;
        return compiled;
      },
    };
    const server = await macroDocsAsync({
      base: 'content/docs',
      docs: { head: { './[version].mdx': { frontmatter: compiled.frontmatter } }, body },
      meta: { entries: {} },
    });
    const browser = browserRuntime.docs({ entries: body });

    for (const { client } of [server, browser]) {
      const page = client().getPage('[version].mdx')!;
      expect(client()).toBe(client());
      expect(client().getPage('./[version].mdx')).toBe(page);
      expect(client().getPage('missing.mdx')).toBeUndefined();

      // memoized, so it can be consumed like `use(page.load())` in render
      const before = loads;
      expect(page.load()).toBe(page.load());
      await page.preload();
      expect((page.body({}) as ReactElement).type).toBe(compiled.default);
      const loaded = await page.load();
      expect(loaded).toMatchObject({ body: compiled.default, toc: [] });
      // the content only, the frontmatter of a page is read on the server
      expect(loaded).not.toHaveProperty('title');
      expect(loads).toBe(before + 1);

      // the page at some params is created once, so it renders with what was preloaded
      const v1 = client().getPage('[version].mdx', { version: 'v1' })!;
      expect(v1).not.toBe(page);
      expect(client().getPage('[version].mdx', { version: 'v1' })).toBe(v1);
    }
  });

  test('client of an eager collection renders without suspending', () => {
    const { client } = browserRuntime.doc({ entries: { 'index.mdx': compiled } });
    const page = client().get('index.mdx')!;

    expect((page.body({}) as ReactElement).type).toBe(compiled.default);
    expect(page.load()).toMatchObject({ status: 'fulfilled', value: { toc: [] } });
  });

  test('client pages leave frontmatter to the server', async () => {
    const exports = {
      ...compiled,
      frontmatter: {
        ...compiled.frontmatter,
        _frontmatterCode() {
          throw new Error('frontmatter executed');
        },
      },
    };

    for (const entries of [{ 'index.mdx': exports }, { 'index.mdx': async () => exports }]) {
      const page = browserRuntime.docs({ entries }).client().getPage('index.mdx')!;
      await page.load();
      expect(page).not.toHaveProperty('title');
    }
  });

  test('a page that fails to load', async () => {
    const { client } = browserRuntime.doc({
      entries: {
        './index.mdx': async () => {
          throw new Error('offline');
        },
      },
    });
    const page = client().get('index.mdx')!;

    await expect(page.load()).rejects.toThrow('offline');
    expect(page.load()).toMatchObject({ status: 'rejected' });
  });

  test('the server API of a collection in the browser', async () => {
    const collection = browserRuntime.docs({ entries: { './index.mdx': async () => compiled } });

    // a module that calls `loader()` evaluates, without entries
    const source = loader(collection.toFumadocsSource(), { baseUrl: '/docs' });
    expect(source.getPages()).toEqual([]);
    expect(collection.docs).toEqual([]);
    expect(browserRuntime.meta().entries).toEqual([]);
    expect(() => collection.getMeta()).toThrow(/not available in the browser/);

    // client code written before `client()` looks up entries: they have the frontmatter of their file once loaded
    const entry = collection.getPage('index.mdx') as unknown as NonNullable<
      ReturnType<typeof fixture.blog.get>
    > & { title?: string };
    expect(entry).not.toBe(collection.client().getPage('index.mdx'));
    expect(entry.title).toBeUndefined();
    await entry.preload();
    expect(entry.title).toBe('Hello');
    expect((entry.body({}) as ReactElement).type).toBe(compiled.default);
    expect(await entry.load()).toMatchObject({ body: compiled.default, toc: [] });

    // the entries of an eager collection have their data from the start
    const eager = browserRuntime.doc({ entries: { './index.mdx': compiled } }).get('index.mdx');
    expect(eager).toMatchObject({ title: 'Hello', toc: [] });
  });
});

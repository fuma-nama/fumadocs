import { expect, test, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { cac } from 'cac';
import { x } from 'tinyexec';
import type { RegistryConnector } from 'fuma-cli/registry/connector';
import { registerFeatureCommands } from '@/commands/feature';
import { getDefaultConfig } from '@/config';
import { loadProject, type Project } from '@/project';
import { type AnyFeature, runFeature } from '@/features';
import { ai } from '@/features/ai';
import { docs } from '@/features/docs';
import { epub } from '@/features/epub';
import { factory } from '@/features/factory';
import { home } from '@/features/home';
import { llms } from '@/features/llms';
import { mcp } from '@/features/mcp';
import { screenshots } from '@/features/screenshots';
import { typeTable } from '@/features/type-table';
import { twoslash } from '@/features/twoslash';

vi.mock(import('tinyexec'), async (load) => ({ ...(await load()), x: vi.fn() }));

/** `dir`: the project inside the temporary directory */
async function project(files: Record<string, string>, dir = '') {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-cli-'));
  for (const [file, content] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await fs.writeFile(path.join(root, file), content);
  }
  const cwd = path.join(root, dir);
  return loadProject(await getDefaultConfig(cwd), cwd);
}

const pkg = JSON.stringify({ dependencies: { next: '16.0.0', 'fumadocs-ui': '17.0.0' } });

/** a registry with the components of `names`, without files */
function registry(names: string[]): RegistryConnector {
  return {
    fetchManifest: async () => ({
      name: 'test',
      components: names.map((name) => ({ name, files: [] })),
      files: {},
    }),
    fetchFile: async () => new Uint8Array(),
  };
}

function run(
  feature: AnyFeature,
  options: Record<string, unknown>,
  app: Project,
  names: string[] = [],
) {
  return runFeature(feature, options, {
    project: app,
    connector: registry(names),
    io: { log: () => {}, confirmOverwrite: async () => true, installDependencies: false },
  });
}

const read = (app: Project, file: string) => fs.readFile(path.join(app.cwd, file), 'utf-8');

test('project: macro collections in lib/source.ts', async () => {
  const { source, baseDir } = await project({
    'package.json': pkg,
    'app/layout.tsx': '',
    'lib/source.ts': `export const docs = defineDocs({ dir: 'docs' });
export const source = loader(docs.toFumadocsSource(), { baseUrl: '/' });`,
  });
  expect(baseDir).toBe('');
  expect(source).toEqual({
    loader: true,
    dynamic: false,
    collections: 'lib/source.ts',
    async: true,
    processedMarkdown: true,
    satteri: false,
    baseUrl: '/',
    dir: 'docs',
  });
});

test('project: config API with src dir & baseUrl from lib/shared.ts', async () => {
  const { source, baseDir } = await project({
    'package.json': pkg,
    'src/app/layout.tsx': '',
    'source.config.ts': `export const docs = defineDocs({ dir: 'content/docs', docs: { async: false } });`,
    'src/lib/shared.ts': `export const docsRoute = '/guide';`,
    'src/lib/source.ts': `import { docsRoute } from './shared';
export const source = loader(docs.toFumadocsSource(), { baseUrl: docsRoute });`,
  });
  expect(baseDir).toBe('src');
  expect(source.collections).toBe('source.config.ts');
  expect(source.async).toBe(false);
  expect(source.baseUrl).toBe('/guide');
});

test('project: options of the collection `source` uses', async () => {
  const files = {
    'package.json': pkg,
    'app/layout.tsx': '',
    'source.config.ts': `export const docs = defineDocs({ dir: 'content/docs' });
export const blog = defineCollections({ type: 'doc', dir: 'content/blog', async: false, postprocess: { includeProcessedMarkdown: false } });`,
    'lib/source.ts': `import { docs } from 'collections/server';
export const source = loader(docs.toFumadocsSource(), { baseUrl: '/docs' });`,
  };
  const app = await project(files);
  expect(app.source).toMatchObject({ async: true, processedMarkdown: true, dir: 'content/docs' });
  await run(epub, {}, app);

  const disabled = await project({
    ...files,
    'source.config.ts': `export const docs = defineDocs({ dir: 'content/docs', docs: { postprocess: { includeProcessedMarkdown: false } } });`,
  });
  expect(disabled.source.processedMarkdown).toBe(false);
  await expect(run(epub, {}, disabled)).rejects.toThrow('includeProcessedMarkdown: false');
  await expect(run(ai, { provider: 'openrouter' }, disabled)).rejects.toThrow(
    'includeProcessedMarkdown: false',
  );
});

test('ai: the route of Factory Cloud reads a source that loads at runtime', async () => {
  const route = 'app/api/chat/route.ts';
  const app = await project({
    'package.json': pkg,
    'app/layout.tsx': '',
    'lib/source.ts': `export async function getSource() {
  return loader(await content.getSource(), { baseUrl: '/docs' });
}`,
    // what the registry installs
    [route]: await fs.readFile(
      new URL('../../../apps/docs/lib/factory/route.ts', import.meta.url),
      'utf8',
    ),
  });
  expect(app.source.dynamic).toBe(true);
  await run(ai, { provider: 'factory' }, app, ['ai/factory']);
  const code = await read(app, route);
  expect(code).toContain("import { getSource } from '@/lib/source';");
  expect(code).toContain('.chat({ source: getSource })');
});

test('project: Astro', async () => {
  const files = {
    'package.json': JSON.stringify({ dependencies: { astro: '7.4.2' } }),
    'astro.config.mjs': `export default defineConfig({ integrations: [fumadocs({ collections: { docs: { dir: 'content/guide' } } })] });`,
    'src/pages/index.astro': '',
    'src/lib/shared.ts': `export const docsRoute = '/guide';`,
    'src/lib/source.ts': `import { toFumadocsSource } from '@fumadocs/astro/source';
import { docsRoute } from './shared';

export const source = loader(
  toFumadocsSource(await getCollection('docs'), await getCollection('meta')),
  { baseUrl: docsRoute },
);`,
  };
  const { framework, baseDir, static: isStatic, source } = await project(files);
  expect(framework).toBe('astro');
  expect(baseDir).toBe('src');
  expect(isStatic).toBe(true);
  expect(source).toEqual({
    loader: true,
    dynamic: false,
    collections: 'astro.config.mjs',
    async: true,
    processedMarkdown: true,
    satteri: true,
    baseUrl: '/guide',
    dir: 'content/guide',
  });

  const server = await project({
    ...files,
    'astro.config.mjs': `export default defineConfig({ output: 'server', integrations: [fumadocs()] });`,
  });
  expect(server.static).toBe(false);

  const adapter = await project({
    ...files,
    'astro.config.mjs': `export default defineConfig({ adapter: node(), integrations: [fumadocs()] });`,
  });
  expect(adapter.static).toBe(false);
});

test('project: other content sources', async () => {
  const { source } = await project({
    'package.json': pkg,
    'app/layout.tsx': '',
    'lib/source.ts': `export const source = loader(createMDXSource(allDocs, allMetas), { baseUrl: '/docs' });`,
  });
  expect(source.collections).toBeNull();
  expect(source.loader).toBe(true);
});

const nextDocs = {
  'package.json': JSON.stringify({ dependencies: { next: '16.0.0' } }),
  'app/layout.tsx': '',
  'source.config.ts': `import { defineDocs } from 'fumadocs-mdx/config';

export const docs = defineDocs({ dir: 'content/docs' });
`,
  'lib/source.ts': `import { docs } from 'collections/server';
export const source = loader(docs.toFumadocsSource(), { baseUrl: '/docs' });`,
};

test('llms: required by mcp, detected by `docsLlms`', async () => {
  const app = await project(nextDocs);
  expect(await llms.detect!(app)).toBe(false);
  await expect(run(mcp, {}, app)).rejects.toThrow('"mcp" requires "llms"');

  await run(llms, {}, app);
  expect(await read(app, 'lib/source.ts')).toContain('export const docsLlms = llms(source');
  expect(await llms.detect!(app)).toBe(true);
  await run(mcp, {}, app);
  expect(await read(app, 'app/api/mcp/route.ts')).toContain('docsLlms');
});

test('llms: files at their paths on Astro', async () => {
  const app = await project({
    'package.json': JSON.stringify({ dependencies: { astro: '7.4.2' } }),
    'astro.config.mjs': `import fumadocs from '@fumadocs/astro';

export default defineConfig({ integrations: [fumadocs()] });
`,
    'src/lib/source.ts': `import { toFumadocsSource } from '@fumadocs/astro/source';
export const source = loader(toFumadocsSource([], []), { baseUrl: '/docs' });`,
  });
  await run(llms, {}, app);

  expect(await read(app, 'src/pages/[...path].ts')).toContain('await docsLlms.files()');
  expect(await read(app, 'src/lib/source.ts')).not.toContain('renderUrl');
});

test('llms: Next.js i18n rewrites files to a route under `[lang]`', async () => {
  const app = await project({
    ...nextDocs,
    'next.config.mjs': `export default { reactStrictMode: true };`,
    'lib/i18n.ts': `export const i18n = defineI18n({ defaultLanguage: 'en', languages: ['en', 'cn'], hideLocale: 'default-locale' });`,
    'proxy.ts': `export const config = { matcher: ['/docs/:path*', '/:lang/docs/:path*'] };`,
  });
  await run(llms, {}, app);

  expect(await read(app, 'app/[lang]/llms.mdx/[...path]/route.ts')).toContain(
    'docsLlms.files(lang)',
  );
  expect(await read(app, 'next.config.mjs')).toContain(
    "destination: '/:lang/llms.mdx/docs/:path*.md'",
  );
  expect(await read(app, 'proxy.ts')).toContain("'/docs.md'");
});

test('llms: React Router serves files under `/llms.mdx`, and at their paths from a middleware', async () => {
  const app = await project({
    'package.json': JSON.stringify({ dependencies: { 'react-router': '8.5.1' } }),
    'react-router.config.ts': 'export default { ssr: true };',
    'app/root.tsx': `import type { Route } from './+types/root';\n`,
    'app/routes.ts': `export default [index('routes/home.tsx')] satisfies RouteConfig;\n`,
    'source.config.ts': nextDocs['source.config.ts'],
    'app/lib/source.ts': nextDocs['lib/source.ts'],
  });
  await run(llms, {}, app);

  expect(await read(app, 'app/lib/source.ts')).toContain('`/llms.mdx${item.url}`');
  expect(await read(app, 'app/routes.ts')).toContain("route('llms.mdx/*', 'routes/llms.mdx.ts')");
  expect(await read(app, 'app/root.tsx')).toContain('export const middleware = [llmsMiddleware];');
});

test('mcp & epub: Astro routes render on request with static output and an adapter', async () => {
  const app = await project({
    'package.json': JSON.stringify({ dependencies: { astro: '7.4.2' } }),
    'astro.config.mjs': `import fumadocs from '@fumadocs/astro';

export default defineConfig({ output: 'static', adapter: node(), integrations: [fumadocs()] });
`,
    'src/lib/source.ts': `import { toFumadocsSource } from '@fumadocs/astro/source';
export const source = loader(toFumadocsSource([], []), { baseUrl: '/docs' });`,
  });
  expect(app.static).toBe(false);
  await run(llms, {}, app);
  await run(mcp, {}, app);
  await run(epub, {}, app);

  expect(await read(app, 'src/pages/api/mcp.ts')).toContain('export const prerender = false;');
  expect(await read(app, 'src/pages/export/epub.ts')).toContain('export const prerender = false;');
});

const mdx = `import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    ...components,
  } satisfies MDXComponents;
}
`;

const css = `@import 'tailwindcss';
@import 'fumadocs-ui/css/neutral.css';

html {
  scrollbar-gutter: stable;
}
`;

const macroSource = `import { defineDocs } from 'fumadocs-mdx/macro';

export const docs = defineDocs({ dir: 'content/docs' });
export const source = loader(docs.toFumadocsSource(), { baseUrl: '/docs' });
`;

/** the files of a docs site on each framework, as the `docs` feature writes them */
const sites: Record<string, Record<string, string>> = {
  next: {
    'package.json': pkg,
    'next.config.mjs': `import { createMDX } from 'fumadocs-mdx/next';

const config = {
  reactStrictMode: true,
};

export default createMDX()(config);
`,
    'app/layout.tsx': `import './global.css';\n`,
    'app/global.css': css,
    'components/mdx.tsx': mdx,
    'lib/source.ts': macroSource,
  },
  'react-router': {
    'package.json': JSON.stringify({ dependencies: { 'react-router': '8.5.1' } }),
    'vite.config.ts': `export default defineConfig({ plugins: [fumadocsMdx(), reactRouter()] });\n`,
    'app/root.tsx': `import './app.css';\n`,
    'app/app.css': css,
    'app/components/mdx.tsx': mdx,
    'app/lib/source.ts': macroSource,
  },
  'tanstack-start': {
    'package.json': JSON.stringify({ dependencies: { '@tanstack/react-start': '2.0.0' } }),
    'vite.config.ts': `export default defineConfig({ plugins: [fumadocsMdx(), tanstackStart()] });\n`,
    'src/routes/__root.tsx': `import appCss from '@/styles/app.css?url';\n`,
    'src/styles/app.css': css,
    'src/components/mdx.tsx': mdx,
    'src/lib/source.ts': macroSource,
  },
  waku: {
    'package.json': JSON.stringify({ dependencies: { waku: '1.0.0' } }),
    'waku.config.ts': `export default defineConfig({ vite: { plugins: [fumadocsMdx()] } });\n`,
    'src/pages/_root.tsx': `import '../styles/globals.css';\n`,
    'src/styles/globals.css': css,
    'src/components/mdx.tsx': mdx,
    'src/lib/source.ts': macroSource,
  },
  astro: {
    'package.json': JSON.stringify({ dependencies: { 'fumadocs-ui': '17.0.0', astro: '7.4.2' } }),
    'astro.config.mjs': `import { defineConfig } from 'astro/config';
import fumadocs from '@fumadocs/astro';

export default defineConfig({
  integrations: [
    fumadocs({
      components: './src/components/mdx.tsx',
    }),
  ],
});
`,
    'src/layouts/Layout.astro': `---\nimport '../styles/global.css';\n---\n`,
    'src/styles/global.css': css,
    'src/components/mdx.tsx': mdx,
    'src/lib/source.ts': `import { toFumadocsSource } from '@fumadocs/astro/source';
export const source = loader(toFumadocsSource([], []), { baseUrl: '/docs' });`,
  },
};

/** the content of every file in the project */
async function snapshot(app: Project) {
  const out: Record<string, string> = {};
  const entries = await fs.readdir(app.cwd, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    out[path.relative(app.cwd, file)] = await fs.readFile(file, 'utf-8');
  }
  return out;
}

/** the files that differ from `before` */
function changes(before: Record<string, string>, after: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const [file, content] of Object.entries(after))
    if (before[file] !== content) out[file] = content;
  return out;
}

for (const [framework, files] of Object.entries(sites)) {
  test(`type-table & twoslash: ${framework}`, async () => {
    const app = await project(files);
    expect(app.framework).toBe(framework);
    const before = await snapshot(app);
    expect(await typeTable.detect!(app)).toBe(false);
    expect(await twoslash.detect!(app)).toBe(false);

    const notes = [
      ...(await run(typeTable, {}, app)).notes,
      ...(await run(twoslash, {}, app)).notes,
    ];
    const after = await snapshot(app);
    expect(await typeTable.detect!(app)).toBe(true);
    expect(await twoslash.detect!(app)).toBe(true);
    // only usage notes, every step is applied
    expect(notes).toHaveLength(2);
    await expect(changes(before, after)).toMatchFileSnapshot(
      `fixtures/mdx-tooling/${framework}.output.txt`,
    );

    await run(typeTable, {}, app);
    await run(twoslash, {}, app);
    expect(await snapshot(app)).toEqual(after);
  });
}

test('screenshots: the dev server & docs of the project', async () => {
  const app = await project({ ...sites.astro, 'pnpm-lock.yaml': '' });
  expect(await screenshots.detect!(app)).toBe(false);
  const { notes } = await run(screenshots, {}, app);
  expect(await screenshots.detect!(app)).toBe(true);

  const config = await read(app, 'screenshots.config.ts');
  expect(config).toContain("const url = 'http://localhost:4321';");
  expect(config).toContain("command: 'pnpm run dev'");
  expect(await read(app, 'screenshots.ts')).toContain("page.goto('/docs'");
  expect(await read(app, '.gitignore')).toContain('test-results');
  expect(JSON.parse(await read(app, 'package.json'))).toMatchObject({
    scripts: { screenshots: expect.stringContaining('playwright test -c screenshots.config.ts') },
    devDependencies: { '@playwright/test': expect.any(String) },
  });
  expect(notes[0]).toContain('`pnpm run screenshots`');
});

test('type-table & twoslash: Sätteri collections in `source.config.ts`', async () => {
  const app = await project({
    ...nextDocs,
    'source.config.ts': `import { defineDocs } from 'fumadocs-mdx/config';

export const docs = defineDocs({ dir: 'content/docs', docs: { compiler: 'satteri' } });
`,
  });
  expect(app.source.satteri).toBe(true);
  await run(typeTable, {}, app);
  await run(twoslash, {}, app);
  expect(await read(app, 'source.config.ts')).toMatchInlineSnapshot(`
    "import { defineDocs, defineConfig } from 'fumadocs-mdx/config';
    import { remarkAutoTypeTable } from '@fumadocs/satteri/remark-auto-type-table';
    import { transformerTwoslash } from 'fumadocs-twoslash';
    import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins';

    export const docs = defineDocs({ dir: 'content/docs', docs: { compiler: 'satteri' } });

    export default defineConfig({
      satteriOptions: {
        mdastPlugins: [remarkAutoTypeTable()],
        rehypeCodeOptions: {
          transformers: [
            ...(rehypeCodeDefaultOptions.transformers ?? []),
            transformerTwoslash(),
          ],
        },
      },
    });
    "
  `);
});

test('type-table & twoslash: merge into existing MDX options', async () => {
  const app = await project({
    ...nextDocs,
    'source.config.ts': `import { defineConfig, defineDocs } from 'fumadocs-mdx/config';
import remarkMath from 'remark-math';

export const docs = defineDocs({ dir: 'content/docs' });

export default defineConfig({
  mdxOptions: {
    remarkPlugins: [remarkMath],
    rehypeCodeOptions: {
      themes: { light: 'github-light', dark: 'github-dark' },
      transformers: [transformerA()],
    },
  },
});
`,
  });
  await run(typeTable, {}, app);
  await run(twoslash, {}, app);
  expect(await read(app, 'source.config.ts')).toMatchInlineSnapshot(`
    "import { defineConfig, defineDocs } from 'fumadocs-mdx/config';
    import remarkMath from 'remark-math';
    import { remarkAutoTypeTable } from 'fumadocs-typescript';
    import { transformerTwoslash } from 'fumadocs-twoslash';

    export const docs = defineDocs({ dir: 'content/docs' });

    export default defineConfig({
      mdxOptions: {
        remarkPlugins: [remarkMath, remarkAutoTypeTable],
        rehypeCodeOptions: {
          themes: { light: 'github-light', dark: 'github-dark' },
          transformers: [transformerA(), transformerTwoslash()],
        },
      },
    });
    "
  `);
});

test('type-table & twoslash: leave MDX options it cannot edit to the user', async () => {
  const config = `import { defineConfig } from 'fumadocs-mdx/config';

export default defineConfig({
  mdxOptions: async () => ({ remarkPlugins: [] }),
});
`;
  const app = await project({ ...nextDocs, 'source.config.ts': config });
  const { notes } = await run(typeTable, {}, app);
  expect(await read(app, 'source.config.ts')).toBe(config);
  expect(notes[0]).toMatchInlineSnapshot(`
    "Add \`remarkAutoTypeTable\` to \`mdxOptions.remarkPlugins\` of \`defineConfig()\` in source.config.ts:
    import { remarkAutoTypeTable } from 'fumadocs-typescript';"
  `);
  expect((await run(twoslash, {}, app)).notes[0]).toMatchInlineSnapshot(`
    "Add \`transformerTwoslash()\` to \`mdxOptions.rehypeCodeOptions.transformers\` of \`defineConfig()\` in source.config.ts, after \`...(rehypeCodeDefaultOptions.transformers ?? [])\`:
    import { transformerTwoslash } from 'fumadocs-twoslash';
    import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins';"
  `);

  const other = await project({
    'package.json': pkg,
    'app/layout.tsx': '',
    'lib/source.ts': `export const source = loader(createMDXSource(allDocs, allMetas), { baseUrl: '/docs' });`,
  });
  await expect(run(typeTable, {}, other)).rejects.toThrow('requires Fumadocs MDX');
});

for (const dir of ['', 'apps/docs']) {
  test(`factory: project at ${dir || 'the repository root'}`, async () => {
    const files: Record<string, string> = { [dir ? 'yarn.lock' : 'pnpm-lock.yaml']: '' };
    if (dir) files['package.json'] = '{"packageManager":"yarn@4.6.0"}';
    for (const [file, content] of Object.entries(nextDocs)) files[path.join(dir, file)] = content;
    const app = await project(files, dir);
    const root = path.resolve(app.cwd, path.relative(dir, ''));
    expect(factory.supports(app)).toContain('in a git repository');
    execFileSync('git', ['init', '-b', 'main'], { cwd: root });
    expect(factory.supports(app)).toBe(true);

    const { notes } = await run(factory, { workflow: true, model: 'example/model' }, app);
    await expect({
      'factory.config.ts': await read(app, 'factory.config.ts'),
      '.github/workflows/docs-factory.yml': await fs.readFile(
        path.join(root, '.github/workflows/docs-factory.yml'),
        'utf-8',
      ),
      notes,
    }).toMatchFileSnapshot(`fixtures/factory/${dir ? 'monorepo' : 'root'}.output.txt`);
  });
}

test.each([
  ['package-lock.json', 'npm ci', 'npm run'],
  ['pnpm-lock.yaml', 'pnpm i --frozen-lockfile', 'pnpm run'],
  ['yarn.lock', 'yarn install --frozen-lockfile', 'yarn run'],
  ['.yarnrc.yml', 'yarn install --immutable', 'yarn run'],
  ['bun.lock', 'npm install -g bun && bun install --frozen-lockfile', 'bun run'],
  ['deno.lock', 'npm install -g deno && deno install --frozen', 'deno task'],
])('factory: the commands with %s', async (file, install, script) => {
  const app = await project({
    ...nextDocs,
    'package.json': JSON.stringify({
      scripts: { 'types:check': 'tsc --noEmit' },
      dependencies: { next: '16.0.0' },
    }),
    [file]: '',
    ...(file === '.yarnrc.yml' ? { 'yarn.lock': '' } : {}),
  });
  execFileSync('git', ['init', '-b', 'main'], { cwd: app.cwd });
  await run(factory, { workflow: true, model: 'example/model' }, app);
  expect(await read(app, '.github/workflows/docs-factory.yml')).toContain(
    `\n      install: ${install}\n`,
  );
  expect(await read(app, 'factory.config.ts')).toContain(`checks: ['${script} types:check']`);
});

test('factory: a nested Yarn workspace uses its own version for installs and additions', async () => {
  const app = await project(
    {
      'pnpm-lock.yaml': '',
      'sites/yarn.lock': '',
      'sites/.yarnrc.yml': 'nodeLinker: node-modules',
      'sites/docs/package.json': pkg,
    },
    'sites/docs',
  );
  execFileSync('git', ['init', '-b', 'main'], { cwd: path.resolve(app.cwd, '../..') });
  expect(app.packageManager).toBe('yarn');
  await runFeature(
    factory,
    { workflow: true, model: 'example/model' },
    {
      project: app,
      connector: registry([]),
      io: { log: () => {}, confirmOverwrite: async () => true, installDependencies: true },
    },
  );
  expect(x).toHaveBeenCalledWith(
    'yarn',
    ['add', '-D', '@fumadocs/factory', 'vite'],
    expect.anything(),
  );
  expect(await read(app, '../../.github/workflows/docs-factory.yml')).toContain(
    'install: yarn install --immutable',
  );
});

test('factory: Plug’n’Play in an intermediate workspace', async () => {
  const app = await project(
    {
      'pnpm-lock.yaml': '',
      'sites/yarn.lock': '',
      'sites/.pnp.cjs': '',
      'sites/docs/package.json': pkg,
    },
    'sites/docs',
  );
  execFileSync('git', ['init', '-b', 'main'], { cwd: path.resolve(app.cwd, '../..') });
  expect(factory.supports(app)).toContain("Plug'n'Play");
});

test('factory: a workspace package that names its package manager is still Plug’n’Play', async () => {
  const app = await project(
    {
      'yarn.lock': '',
      '.pnp.cjs': '',
      '.yarnrc.yml': '',
      'docs/package.json': '{"packageManager":"yarn@4.6.0","dependencies":{"next":"*"}}',
    },
    'docs',
  );
  execFileSync('git', ['init', '-b', 'main'], { cwd: path.dirname(app.cwd) });
  expect(factory.supports(app)).toContain("Plug'n'Play");
});

test('factory: an independent site inside a Plug’n’Play repository', async () => {
  const app = await project(
    {
      'yarn.lock': '',
      '.pnp.cjs': '',
      '.yarnrc.yml': '',
      'docs/package.json': pkg,
      'docs/yarn.lock': '',
    },
    'docs',
  );
  execFileSync('git', ['init', '-b', 'main'], { cwd: path.dirname(app.cwd) });
  await run(factory, { workflow: true, model: 'example/model' }, app);
  expect(await read(app, '../.github/workflows/docs-factory.yml')).toContain(
    'install: yarn install --frozen-lockfile',
  );
});

test('factory: a package manager that it has no command for', async () => {
  const app = await project({ ...nextDocs, 'aube-lock.yaml': '' });
  execFileSync('git', ['init', '-b', 'main'], { cwd: app.cwd });
  expect(factory.supports(app)).toContain('not with `aube`');
});

test('factory: the options', async () => {
  const app = await project({ ...nextDocs, 'content/docs/index.mdx': '# Hello\n' });
  execFileSync('git', ['init', '-b', 'main'], { cwd: app.cwd });
  const cwd = process.cwd();
  process.chdir(app.cwd);
  // the prompts and the spinner
  const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  /** the config written by `fumadocs feature factory` with `args`, without a terminal */
  async function command(...args: string[]) {
    const cli = cac('fumadocs');
    registerFeatureCommands(cli, () => registry([]));
    cli.parse(['node', 'fumadocs', 'feature', 'factory', '--yes', '--no-install', ...args], {
      run: false,
    });
    await cli.runMatchedCommand();
    return read(app, 'factory.config.ts');
  }

  try {
    await expect(run(factory, { workflow: true }, app)).rejects.toThrow(
      'the workflow needs a `model`',
    );
    await expect(command()).rejects.toThrow('--model is required without a terminal');
    await expect(command('--model', 'model')).rejects.toThrow(
      'invalid value for --model: expected an id like provider/model',
    );
    expect(await command('--no-workflow')).not.toContain('model:');
    const model = "model: 'example/model'";
    expect(await command('--no-workflow', '--model', 'example/model')).toContain(model);
    expect(existsSync(path.join(app.cwd, '.github'))).toBe(false);
    expect(await command('--model', 'example/model')).toContain(model);
    expect(existsSync(path.join(app.cwd, '.github'))).toBe(true);
  } finally {
    stdout.mockRestore();
    process.chdir(cwd);
  }
});

test('factory: without a workflow', async () => {
  const app = await project({
    'package.json': JSON.stringify({
      scripts: { lint: 'eslint', typecheck: 'tsc --noEmit' },
      dependencies: { next: '16.0.0' },
    }),
    'pnpm-lock.yaml': '',
    'src/app/layout.tsx': '',
    'src/lib/source.ts': `const docs = defineDocs({ dir: 'content' });
export const source = loader(docs.toFumadocsSource());`,
    'src/lib/i18n.ts': '',
  });
  execFileSync('git', ['init', '-b', 'main'], { cwd: app.cwd });
  const { notes } = await run(factory, { workflow: false }, app);
  expect(await read(app, 'factory.config.ts'))
    .toBe(`import { defineConfig } from '@fumadocs/factory';
import { source } from './src/lib/source';

export default defineConfig({
  // the pages of your docs
  source,
  // what the agent can edit, relative to the root of the repository
  include: ['content', 'src/components', 'public'],
  // commands that have to pass
  checks: ['pnpm run typecheck'],
});
`);
  expect(await read(app, 'factory.vite.ts')).toBe(`import { fumadocsMdx } from 'fumadocs-mdx/vite';
import { defineConfig } from 'vite';

// loads \`factory.config.ts\`, add the plugins that \`src/lib/source.ts\` needs
export default defineConfig({
  plugins: [fumadocsMdx()],
  resolve: { tsconfigPaths: true },
});
`);
  expect(existsSync(path.join(app.cwd, '.github'))).toBe(false);
  expect(notes).toEqual([
    expect.stringContaining('`content/**/*.ja.mdx`'),
    expect.stringContaining('run --init --model provider/model'),
  ]);
});

test('factory: the module of the loader, like in zod, nuqs, Fumadocs and prisma/web', async () => {
  const configOf = async (files: Record<string, string>) => {
    const app = await project({ ...files, 'package.json': pkg, 'package-lock.json': '' });
    execFileSync('git', ['init', '-b', 'main'], { cwd: app.cwd });
    await run(factory, { workflow: false }, app);
    const [, imported, option] =
      /^(import .+ from '\.\/.+';)\n[^]+\n {2}(source.*),$/m.exec(
        await read(app, 'factory.config.ts'),
      ) ?? [];
    return [imported, option];
  };
  const loader = (name: string) => `import { loader } from 'fumadocs-core/source';
export const ${name} = loader({ baseUrl: '/', source: docs.toFumadocsSource() });`;
  const type = "import type { InferPageType } from 'fumadocs-core/source';";

  expect(
    await configOf({
      'app/layout.tsx': '',
      'loaders/source.ts': `${loader('blog')}\nexport const source = loader<Docs>({});`,
      'loaders/get-llm-text.ts': type,
      'loader.test.ts': "const fixture = 'export const ghost = loader({});';",
    }),
  ).toEqual(["import { source } from './loaders/source';", 'source']);
  expect(
    await configOf({ 'src/app/layout.tsx': '', 'src/app/source.ts': loader('source') }),
  ).toEqual(["import { source } from './src/app/source';", 'source']);
  expect(
    await configOf({
      'app/layout.tsx': '',
      'lib/source.ts':
        'export const source = { files: [] };\nexport function getSource() {\n  return loader(source, {});\n}',
    }),
  ).toEqual(["import { getSource } from './lib/source';", 'source: getSource']);
  expect(
    await configOf({
      'app/layout.tsx': '',
      'lib/llms.ts':
        "import { llms } from 'fumadocs-core/source';\nexport const docsLlms = llms(source);",
      'lib/source/index.tsx': loader('source'),
    }),
  ).toEqual(["import { source } from './lib/source/index';", 'source']);
  expect(
    await configOf({
      'src/app/layout.tsx': '',
      'scripts/lint.ts': type,
      'src/lib/source.tsx': loader('blog'),
    }),
  ).toEqual(["import { blog } from './src/lib/source';", 'source: blog']);
});

test('factory: the docs sites of a monorepo share the workflow', async () => {
  const files: Record<string, string> = { 'pnpm-lock.yaml': '' };
  for (const [file, content] of Object.entries(nextDocs)) {
    files[`apps/docs/${file}`] = content;
    files[`apps/blog/${file}`] = content;
  }
  const docs = await project(files, 'apps/docs');
  const root = path.resolve(docs.cwd, '../..');
  execFileSync('git', ['init', '-b', 'main'], { cwd: root });
  const confirmOverwrite = vi.fn(async () => false);
  for (const cwd of [docs.cwd, path.join(root, 'apps/blog')])
    await runFeature(
      factory,
      { workflow: true, model: 'example/model' },
      {
        project: await loadProject(await getDefaultConfig(cwd), cwd),
        connector: registry([]),
        io: { log: () => {}, confirmOverwrite, installDependencies: false },
      },
    );
  expect(confirmOverwrite).not.toHaveBeenCalled();
  expect(await fs.readFile(path.join(root, 'apps/blog/factory.config.ts'), 'utf-8')).toContain(
    "include: ['apps/blog/content/docs', 'apps/blog/components', 'apps/blog/public']",
  );
});

test('factory: the branch of the workflow', async () => {
  const branches = async (app: Project) => {
    await run(factory, { workflow: true, model: 'example/model' }, app);
    return /branches: (.+)/.exec(await read(app, '.github/workflows/docs-factory.yml'))?.[1];
  };

  const fresh = await project(nextDocs);
  execFileSync('git', ['init', '-b', 'trunk'], { cwd: fresh.cwd });
  expect(await branches(fresh)).toBe('["trunk"]');

  // the default branch that `git clone` records, with no remote to reach
  const clone = await project(nextDocs);
  execFileSync('git', ['init', '-b', 'topic'], { cwd: clone.cwd });
  execFileSync('git', ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk'], {
    cwd: clone.cwd,
  });
  expect(await branches(clone)).toBe('["trunk"]');
});

test('factory: another content source, and Astro', async () => {
  const cms = await project({
    'package.json': JSON.stringify({ dependencies: { next: '16.0.0' } }),
    'package-lock.json': '',
    'lib/source.ts': 'export async function getSource() {}',
  });
  execFileSync('git', ['init', '-b', 'main'], { cwd: cms.cwd });
  await run(factory, { workflow: false }, cms);
  expect(await read(cms, 'factory.config.ts')).toContain('source: getSource,');
  expect(await read(cms, 'factory.vite.ts')).not.toContain('fumadocsMdx');

  const astro = await project({
    'package.json': JSON.stringify({ dependencies: { astro: '7.0.0' } }),
    'package-lock.json': '',
    'astro.config.mjs': '',
    'src/lib/source.ts':
      "import { toFumadocsSource } from '@fumadocs/astro/source';\nexport const source = loader(toFumadocsSource());",
  });
  execFileSync('git', ['init', '-b', 'main'], { cwd: astro.cwd });
  await run(factory, { workflow: false }, astro);
  expect(await read(astro, 'factory.vite.ts')).toContain('@fumadocs/astro/vite');
});

test('home: connects the page of `create-fumadocs-app`', async () => {
  const example = path.join(import.meta.dirname, '../../../examples/next/app');
  const files: Record<string, string> = { ...sites.next };
  for (const file of ['(home)/page.tsx', 'layout.tsx', 'global.css'])
    files[`app/${file}`] = await fs.readFile(path.join(example, file), 'utf-8');
  const app = await project(files);
  const { notes } = await run(home, { template: 'studio' }, app);
  expect(await read(app, 'app/(home)/page.tsx')).toMatchInlineSnapshot(`
    "import { content, HomePage } from '@/components/home-page';

    export const metadata = {
      title: { absolute: \`\${content.name}: \${content.title}\` },
      description: content.description,
    };

    export default function Page() {
      return <HomePage />;
    }
    "
  `);
  expect(await read(app, 'app/global.css')).toContain(
    "@import 'fumadocs-ui/css/preset.css';\n@import '../styles/theme.css';\n",
  );
  expect(await read(app, 'app/layout.tsx')).not.toMatch(/inter|font/i);
  expect(notes).toHaveLength(1);
  // another style leaves what is connected
  expect((await run(home, { template: 'minimal' }, app)).notes).toHaveLength(1);

  // a page and fonts of their own stay
  files['app/(home)/page.tsx'] = 'export default () => <Landing />;\n';
  files['app/layout.tsx'] = files['app/layout.tsx'].replace("['latin']", "['cyrillic']");
  const own = await project(files);
  expect((await run(home, { template: 'studio' }, own)).notes).toHaveLength(4);
  expect(await read(own, 'app/(home)/page.tsx')).toBe(files['app/(home)/page.tsx']);
  expect(await read(own, 'app/layout.tsx')).toBe(files['app/layout.tsx']);
});

test('home: notes what is left on other frameworks', async () => {
  const app = await project(sites.astro);
  expect((await run(home, { template: 'studio' }, app)).notes).toHaveLength(4);
  expect(await read(app, 'src/styles/global.css')).toContain("@import './theme.css';");
});

test('home: the graphics of a template stand beside its page', async () => {
  const app = await project(sites.next);
  await run(home, { template: 'studio' }, app);
  expect(await read(app, 'components/home-page.tsx')).toContain("from './home-graphics'");
  const graphics = await read(app, 'components/home-graphics.tsx');
  expect(graphics).toContain('fumadocs-ui/components/codeblock.rsc');
  expect(graphics).not.toContain('DynamicCodeBlock');

  const plain = await project(sites.next);
  await run(home, { template: 'minimal' }, plain);
  await expect(read(plain, 'components/home-graphics.tsx')).rejects.toThrow();
});

test('type-table, twoslash & home: collections without a `source` loader', async () => {
  const app = await project({
    'package.json': JSON.stringify({
      dependencies: { waku: '1.0.0', 'fumadocs-ui': '17.0.0' },
    }),
    'package-lock.json': '',
    'src/lib/source.ts': "export const docs = defineDocs({ dir: 'content' });",
    'src/app.css': "@import 'tailwindcss';\n",
    'src/components/mdx.tsx': `import defaultMdxComponents from 'fumadocs-ui/mdx';

export default { ...defaultMdxComponents };
`,
  });
  expect(app).toMatchObject({
    framework: 'waku',
    baseDir: 'src',
    source: { collections: 'src/lib/source.ts', dir: 'content', loader: false },
  });
  expect((await run(typeTable, {}, app)).notes).toHaveLength(1);
  expect((await run(twoslash, {}, app)).notes).toHaveLength(1);
  await run(home, { template: 'minimal' }, app);
  expect(await read(app, 'source.config.ts')).toContain('remarkPlugins: [remarkAutoTypeTable]');
  expect(await read(app, 'src/components/mdx.tsx')).toContain('...Twoslash, TypeTable');
  expect(await read(app, 'src/app.css')).toBe(`@import 'tailwindcss';
@import 'fumadocs-twoslash/twoslash.css';
@import './styles/theme.css';
`);
  // its route reads `source`
  await expect(run(mcp, {}, app)).rejects.toThrow('requires');
});

test('docs: imports its styles before the rules of the app', async () => {
  const app = await project({
    'package.json': JSON.stringify({ dependencies: { next: '16.0.0', tailwindcss: '4.0.0' } }),
    'app/layout.tsx': `import './globals.css';\n`,
    'app/globals.css': "@import 'tailwindcss';\n\na { color: red; }\n",
  });
  await run(docs, { i18n: false }, app);
  expect(await read(app, 'app/globals.css')).toBe(`@import 'tailwindcss';
@import 'fumadocs-ui/css/neutral.css';
@import 'fumadocs-ui/css/preset.css';

a { color: red; }
`);
});

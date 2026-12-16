import { expect, test, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { cac } from 'cac';
import type { RegistryConnector } from 'fuma-cli/registry/connector';
import { registerFeatureCommands } from '@/commands/feature';
import { getDefaultConfig } from '@/config';
import { loadProject, type Project } from '@/project';
import { type AnyFeature, runFeature } from '@/features';
import { ai } from '@/features/ai';
import { epub } from '@/features/epub';
import { factory } from '@/features/factory';
import { llms } from '@/features/llms';
import { mcp } from '@/features/mcp';
import { typeTable } from '@/features/type-table';
import { twoslash } from '@/features/twoslash';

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

const pkg = JSON.stringify({ dependencies: { next: '16.0.0' } });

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

test('detects Fumapress sites, and only UI is for them', async () => {
  const site = await project({ 'press.config.tsx': '', 'package.json': '{}' });
  expect(site).toMatchObject({ framework: 'waku', fumapress: true });
  await expect(run(ai, {}, site)).rejects.toThrow('Fumapress');

  const astro = await project({ 'press.config.tsx': '', 'astro.config.mjs': '' });
  expect(astro).toMatchObject({ framework: 'astro', fumapress: true });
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
    'package.json': JSON.stringify({ dependencies: { astro: '7.4.2' } }),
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
    import { createGenerator, createFileSystemGeneratorCache } from 'fumadocs-typescript';
    import { remarkAutoTypeTable } from '@fumadocs/satteri/remark-auto-type-table';
    import { transformerTwoslash } from 'fumadocs-twoslash';
    import { createFileSystemTypesCache } from 'fumadocs-twoslash/cache-fs';
    import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins';

    export const docs = defineDocs({ dir: 'content/docs', docs: { compiler: 'satteri' } });

    const generator = createGenerator({
      cache: createFileSystemGeneratorCache('.cache/fumadocs-typescript'),
    });

    export default defineConfig({
      satteriOptions: {
        mdastPlugins: [remarkAutoTypeTable({ generator })],
        rehypeCodeOptions: {
          transformers: [
            ...(rehypeCodeDefaultOptions.transformers ?? []),
            transformerTwoslash({ typesCache: createFileSystemTypesCache({ dir: '.cache/twoslash' }) }),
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
    import { remarkAutoTypeTable, createGenerator, createFileSystemGeneratorCache } from 'fumadocs-typescript';
    import { transformerTwoslash } from 'fumadocs-twoslash';
    import { createFileSystemTypesCache } from 'fumadocs-twoslash/cache-fs';

    export const docs = defineDocs({ dir: 'content/docs' });

    const generator = createGenerator({
      cache: createFileSystemGeneratorCache('.cache/fumadocs-typescript'),
    });

    export default defineConfig({
      mdxOptions: {
        remarkPlugins: [remarkMath, [remarkAutoTypeTable, { generator }]],
        rehypeCodeOptions: {
          themes: { light: 'github-light', dark: 'github-dark' },
          transformers: [transformerA(), transformerTwoslash({ typesCache: createFileSystemTypesCache({ dir: '.cache/twoslash' }) })],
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
    "Add \`[remarkAutoTypeTable, { generator }]\` to \`mdxOptions.remarkPlugins\` of \`defineConfig()\` in source.config.ts:
    import { remarkAutoTypeTable, createGenerator, createFileSystemGeneratorCache } from 'fumadocs-typescript';

    const generator = createGenerator({
      cache: createFileSystemGeneratorCache('.cache/fumadocs-typescript'),
    });"
  `);
  expect((await run(twoslash, {}, app)).notes[0]).toMatchInlineSnapshot(`
    "Add \`transformerTwoslash({ typesCache: createFileSystemTypesCache({ dir: '.cache/twoslash' }) })\` to \`mdxOptions.rehypeCodeOptions.transformers\` of \`defineConfig()\` in source.config.ts, after \`...(rehypeCodeDefaultOptions.transformers ?? [])\`:
    import { transformerTwoslash } from 'fumadocs-twoslash';
    import { createFileSystemTypesCache } from 'fumadocs-twoslash/cache-fs';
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

for (const { lockfile, install, publish, upgrades } of [
  {
    lockfile: 'package-lock.json',
    install: 'npm ci',
    publish: 'npm ci --ignore-scripts',
    upgrades: true,
  },
  {
    lockfile: 'bun.lock',
    install: 'npm install -g bun && bun install --frozen-lockfile',
    publish: 'npm install -g bun && bun install --frozen-lockfile --ignore-scripts',
    upgrades: true,
  },
  {
    lockfile: 'deno.lock',
    install: 'npm install -g deno && deno install --frozen',
    publish: 'npm install -g deno && deno install --frozen',
    upgrades: false,
  },
]) {
  test(`factory: the workflow with ${lockfile}`, async () => {
    const app = await project({ ...nextDocs, [lockfile]: '' });
    execFileSync('git', ['init', '-b', 'main'], { cwd: app.cwd });
    const { notes } = await run(factory, { workflow: true, model: 'example/model' }, app);

    const workflow = await read(app, '.github/workflows/docs-factory.yml');
    const commands: string[] = [];
    for (const [, command] of workflow.matchAll(/ run: (.*(?:install|npm ci).*)$/gm))
      commands.push(command);
    expect(commands).toEqual([install, publish]);
    expect(workflow.includes('\n  schedule:')).toBe(upgrades);
    expect(workflow.includes('\n      upgrade:')).toBe(upgrades);
    expect(notes.at(-1)?.includes('Each Monday, a run upgrades Fumadocs.')).toBe(upgrades);
  });
}

test('factory: the workflow of newer versions of Yarn, and package managers without one', async () => {
  const app = await project({ ...nextDocs, 'yarn.lock': '', '.yarnrc.yml': '' });
  execFileSync('git', ['init', '-b', 'main'], { cwd: app.cwd });
  await run(factory, { workflow: true, model: 'example/model' }, app);
  expect(await read(app, '.github/workflows/docs-factory.yml')).toContain(
    'run: corepack enable && yarn install --immutable --mode=skip-build\n',
  );

  // the config is next to the lockfile, which can be the one of the site
  const files: Record<string, string> = {
    'apps/docs/yarn.lock': '',
    'apps/docs/.yarnrc.yml': '',
  };
  for (const [file, content] of Object.entries(nextDocs)) files[`apps/docs/${file}`] = content;
  const own = await project(files, 'apps/docs');
  const root = path.join(own.cwd, '../..');
  execFileSync('git', ['init', '-b', 'main'], { cwd: root });
  await run(factory, { workflow: true, model: 'example/model' }, own);
  expect(
    await fs.readFile(path.join(root, '.github/workflows/docs-factory.yml'), 'utf-8'),
  ).toContain('run: corepack enable && yarn install --immutable --mode=skip-build\n');

  const other = await project({ ...nextDocs, 'aube-lock.yaml': '' });
  execFileSync('git', ['init', '-b', 'main'], { cwd: other.cwd });
  expect(factory.supports(other)).toContain('not with `aube`');
});

test('factory: the workflow of a project behind a symlink', async () => {
  const files: Record<string, string> = { 'apps/docs/content/docs/index.mdx': '# Hello\n' };
  for (const [file, content] of Object.entries(nextDocs)) files[`apps/docs/${file}`] = content;
  const app = await project(files, 'apps/docs');
  const root = path.resolve(app.cwd, '../..');
  execFileSync('git', ['init', '-b', 'main'], { cwd: root });
  // the symlink is between the repository root and the project
  const link = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-cli-')), 'apps');
  await fs.symlink(path.join(root, 'apps'), link);
  const cwd = path.join(link, 'docs');
  const log = vi.fn();
  await runFeature(
    factory,
    { workflow: true, model: 'example/model' },
    {
      project: await loadProject(await getDefaultConfig(cwd), cwd),
      connector: registry([]),
      io: { log, confirmOverwrite: async () => true, installDependencies: false },
    },
  );
  expect(log).toHaveBeenCalledWith('created ../../.github/workflows/docs-factory.yml');
  expect(
    await fs.readFile(path.join(root, '.github/workflows/docs-factory.yml'), 'utf-8'),
  ).toContain("working-directory: 'apps/docs'");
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

test('factory: without a workflow, and a source that loads on demand', async () => {
  const app = await project({
    ...nextDocs,
    'package.json': JSON.stringify({
      scripts: { lint: 'eslint', typecheck: 'tsc --noEmit' },
      dependencies: { next: '16.0.0' },
    }),
    'pnpm-lock.yaml': '',
    'src/app/layout.tsx': '',
    'src/lib/source.ts': 'export async function getSource() {}',
  });
  execFileSync('git', ['init', '-b', 'main'], { cwd: app.cwd });
  const { notes } = await run(factory, { workflow: false }, app);
  expect(await read(app, 'factory.config.ts'))
    .toBe(`import { defineConfig } from '@fumadocs/factory';
import { getSource } from './src/lib/source';

export default defineConfig({
  source: getSource,
  checks: ['pnpm run typecheck'],
  // what the agent can edit next to the pages
  include: ['src/components/**', 'public/**'],
});
`);
  expect(existsSync(path.join(app.cwd, '.github'))).toBe(false);
  expect(notes).toEqual([expect.stringContaining('run --since main --model provider/model')]);
});

test('factory: where the source of a site can be', async () => {
  const { 'lib/source.ts': _, ...site } = nextDocs;
  /** the second line of the config, or why there is none */
  async function setup(files: Record<string, string>) {
    const app = await project({ ...site, ...files });
    execFileSync('git', ['init', '-b', 'main'], { cwd: app.cwd });
    const supported = factory.supports(app);
    if (supported !== true) return supported;
    await run(factory, { workflow: false }, app);
    return (await read(app, 'factory.config.ts')).split('\n')[1];
  }

  const source = "import { source } from './lib/source';";
  const getSource = "import { getSource } from './lib/source';";
  expect(await setup({ 'lib/source.tsx': 'export const source = loader();' })).toBe(source);
  expect(await setup({ 'lib/source/index.tsx': 'export const source = loader();' })).toBe(source);
  expect(await setup({ 'lib/source/index.ts': 'export const getSource = cache();' })).toBe(
    getSource,
  );

  const other = { 'lib/source.ts': 'export const docs = 1;' };
  expect(await setup(other)).toMatch(/Write `factory\.config\.ts` by hand.+`loader\(\)`/);
  // and it is kept
  expect(await setup({ ...other, 'factory.config.ts': 'import\nby hand' })).toBe('by hand');
  expect(await setup({ 'lib/source.ts': 'export const source = 1;', '.pnp.cjs': '' })).toContain(
    'needs `node_modules`',
  );
});

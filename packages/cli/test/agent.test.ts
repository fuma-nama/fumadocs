import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { x } from 'tinyexec';
import { agent } from '@/commands/agent';

const cwd = process.cwd();
const log = vi.spyOn(console, 'log').mockImplementation(() => {});

/** the output of `fumadocs agent` in a project with `files` */
async function run(files: Record<string, string>, guide?: string) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-cli-'));
  for (const [file, content] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await fs.writeFile(path.join(dir, file), content);
  }
  process.chdir(dir);
  await agent(guide);
  return { dir, output: log.mock.calls.join('\n') };
}

const app = {
  'package.json': JSON.stringify({ dependencies: { next: '16.0.0' } }),
  'app/layout.tsx': '',
  'lib/source.ts': 'export const source = loader(docs.toFumadocsSource(), {});',
};

beforeEach(() => log.mockClear());
afterEach(() => process.chdir(cwd));

test('agent: setup guide without a site, nothing written', async () => {
  const { dir, output } = await run({});
  expect(output).toContain('create-fumadocs-app');
  expect(await fs.readdir(dir)).toEqual([]);
});

test('agent: an unreadable config is not a missing site', async () => {
  await expect(run({ ...app, 'cli.json/file': '' })).rejects.toMatchObject({ code: 'EISDIR' });
});

test('agent: guide with project facts', async () => {
  const { dir, output } = await run({
    ...app,
    'app/layout.tsx': "export const metadata = { metadataBase: new URL('https://acme.dev') };",
    'content/docs/index.mdx':
      '---\ntitle: Acme\n---\n\n## GitHub Pages\n\n```yaml\nname: Deploy to GitHub Pages\n```\n\n' +
      '## Retry on `timeout`\n\n```ts\nky(url, { timeout: 1 });\n```\n',
  });
  expect(output).toContain('agent plan');
  expect(output).toContain('- Framework: next');
  expect(output).not.toContain('## Hints');
  expect(await fs.readdir(dir)).not.toContain('cli.json');
});

test('agent: edit links to a repository the site is not in', async () => {
  const { dir, output } = await run({
    ...app,
    'app/layout.tsx': "export const metadata = { metadataBase: new URL('https://acme.dev') };",
    'lib/shared.ts':
      "export const gitConfig = {\n  user: 'acme',\n  repo: 'sdk',\n  branch: 'main',\n};",
    'app/docs/[[...slug]]/page.tsx':
      'githubUrl={`https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/main`}',
  });
  expect(output).toContain('"edit on GitHub" in `acme/sdk`, but no git remote');

  log.mockClear();
  await x('git', ['init', '-q'], { nodeOptions: { cwd: dir } });
  await x('git', ['remote', 'add', 'origin', 'git@github.com:Acme/sdk.git'], {
    nodeOptions: { cwd: dir },
  });
  await agent();
  expect(log.mock.calls.join('\n')).not.toContain('## Hints');
});

test('agent: features of the project', async () => {
  const { dir, output } = await run(app, 'features');
  expect(output).toContain('feature og --engine <takumi|next-og>');
  expect(output).toContain('"llms" is unavailable');
  expect(output).toContain('"factory" is unavailable');

  log.mockClear();
  await x('git', ['init', '-q'], { nodeOptions: { cwd: dir } });
  await agent('features');
  expect(log.mock.calls.join('\n')).toContain(
    'feature factory [--workflow] [--model <provider/model>]',
  );
});

test('agent: design guide lists the art styles', async () => {
  const { output } = await run({ ...app, 'pnpm-lock.yaml': '' }, 'design');
  expect(output).toContain('| ----- |\n| `minimal` | one short screen');
  expect(output).toContain('pnpm run build\n');
  expect(output).not.toMatch(/\{[a-z-]+\}/);
});

test('agent: write guide has the Markdown page of the docs', async () => {
  const { output } = await run(app, 'write');
  expect(output).toContain('# Markdown Syntax');
  expect(output).toContain('<auto-type-table path=');
  expect(output).toContain('](/docs/next/markdown/typescript');
  expect(output).toContain('- Framework: next');
});

test('agent: only names the files that a site has', async () => {
  const site = {
    'package.json': JSON.stringify({ dependencies: { waku: '1.0.0' } }),
    'src/lib/source.ts': 'export const source = loader(docs.toFumadocsSource(), {});',
  };
  const generated = await run(site, 'plan');
  expect(generated.output).toContain('- App code is in `src/`');
  expect(generated.output).not.toMatch(/_root\.tsx|shared\.ts/);

  log.mockClear();
  const { output } = await run({ ...site, 'src/pages/_root.tsx': '', 'src/lib/shared.ts': '' });
  expect(output).toContain('`src/pages/_root.tsx`');
  expect(output).toContain('`src/lib/shared.ts`');
});

test('agent: every placeholder has a value', async () => {
  for (const guide of [undefined, 'plan', 'write', 'design', 'features']) {
    log.mockClear();
    const { output } = await run(app, guide);
    // the path params of a sample
    expect(output.replaceAll('/users/{id}', '')).not.toMatch(/\{[a-z]+(-[a-z]+)*\}/);
  }
});

test('agent: unknown guide', async () => {
  await expect(agent('nope')).rejects.toThrow('available: plan, write, design, features');
});

test('agent: hints', async () => {
  const { output } = await run({
    ...app,
    'lib/shared.ts': `export const appName = 'My App';\nexport const gitConfig = { user: 'fuma-nama' };`,
    'components/home-page.tsx':
      "const content = { title: 'Say what your product is for in one line.' };",
    'app/layout.tsx': "import { Inter } from 'next/font/google';\nimport './global.css';",
    'app/global.css': "@import 'tailwindcss';",
    'styles/theme.css': '',
    'content/docs/index.mdx': '---\ntitle: Hello World\n---\n\nWelcome',
    'content/docs/install.mdx': '---\ntitle: Install\n---\n\n# Install\n',
    'content/docs/usage.mdx':
      '---\ntitle: Usage\n---\n\n## Basics\n\nThe README notes that retries are on.\n\n' +
      '## beforeRequest\n\n```ts\nky(url, { hooks: { beforeRequest: [] } });\n```\n\n' +
      'word '.repeat(41),
    'content/docs/usage.cn.mdx': '---\ntitle: Usage\n---\n',
    'content/docs/meta.json': JSON.stringify({
      pages: [
        'index',
        'install',
        'guides',
        '[language]',
        '[GitHub](https://github.com)',
        'missing',
      ],
    }),
    'content/docs/guides/index.mdx': '---\ntitle: Guides\n---\n',
    'content/docs/guides/auth.mdx':
      '---\ntitle: Auth\n---\n\n| Option | Type | Default |\n| --- | --- | --- |\n| `key` | `string` | |\n',
    'content/docs/guides/meta.json': JSON.stringify({ pages: ['index', '---Label---', '...'] }),
    'content/docs/api/meta.json': JSON.stringify({ root: true, pages: ['index', '!internal'] }),
    'content/docs/api/index.mdx':
      '---\ntitle: API\n---\n\n<TypeTable type={{ key: { type: "string" } }} />\n',
    'content/docs/[language]/index.mdx': '---\ntitle: SDK\n---\n' + '\n## Install\n'.repeat(8),
    'content/docs/api/internal.mdx': '---\ntitle: Internal\n---\n',
  });

  expect(output.slice(output.indexOf('## Hints'))).toMatchInlineSnapshot(`
    "## Hints

    - \`lib/shared.ts\` still names the site "My App".
    - \`gitConfig\` in \`lib/shared.ts\` still points to the repository of Fumadocs: the navbar links to it, and so do the links to edit a page.
    - \`app/layout.tsx\` sets no \`metadataBase\`, so the Open Graph images of pages get a localhost URL outside Vercel. Set it to the URL of the site, read from an environment variable when the URL is not known yet.
    - \`app/layout.tsx\` loads a font, while \`styles/theme.css\` sets the typefaces of the site. Remove the font from \`app/layout.tsx\`.
    - \`app/global.css\` doesn't import \`styles/theme.css\`, so the typefaces of the site are not applied. Import it after the other imports.
    - \`components/home-page.tsx\` still has its placeholder text, set the \`content\` at its top.
    - Still a sample page of the template: \`content/docs/index.mdx\`.
    - Starts with a \`# \` heading, while a page already renders its \`title\`: \`content/docs/install.mdx\`.
    - Tells the reader where a fact comes from, like "the schema says": \`content/docs/usage.mdx\`. State the fact itself, and leave out what the sources don't say.
    - Has a hand-written table of types: \`content/docs/guides/auth.mdx\`, \`content/docs/api/index.mdx\`. When its rows are the fields of a TypeScript type, generate the table with \`<auto-type-table>\`, set up by \`npx @fumadocs/cli@latest feature type-table\`.
    - Has a heading with a name from the code in plain text, like \`## beforeRequest\`: \`content/docs/usage.mdx\`. Write the name as inline code: \`\`## \`beforeRequest\` \`\`.
    - Is a flat list of 8 or more \`##\` sections: \`content/docs/[language]/index.mdx\`. Group the parts of a topic under its \`##\` heading with \`###\`, like the options of a reference page.
    - Has a paragraph of over 40 words: \`content/docs/usage.mdx\`. Keep the point the reader needs there, and move or delete the rest.
    - \`content/docs/meta.json\` lists \`missing\` in \`pages\`, but its folder has no page or folder of that name. Write it, or remove it from \`pages\` and from the links to it, unless a tool generates it.
    - \`content/docs/meta.json\` sets \`pages\` without \`api\`, \`usage\`, so they are hidden from the sidebar. List them, or add \`"..."\` to include the rest.
    - \`content/docs/guides/meta.json\` lists \`index\` in \`pages\`, so the index page is a separate item inside the folder. Remove it from \`pages\` to open the page by clicking the folder instead."
  `);
});

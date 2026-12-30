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
  const { dir, output } = await run(app);
  expect(output).toContain('agent plan');
  expect(output).toContain('- Framework: next');
  expect(output).not.toContain('## Hints');
  expect(await fs.readdir(dir)).not.toContain('cli.json');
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

test('agent: names no files that a site may not have', async () => {
  const { output } = await run(
    {
      'package.json': JSON.stringify({ dependencies: { waku: '1.0.0' } }),
      'src/lib/source.ts': 'export const source = loader(docs.toFumadocsSource(), {});',
    },
    'plan',
  );
  expect(output).toContain('- App code is in `src/`');
  expect(output).not.toMatch(/_root\.tsx|shared\.ts/);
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
    'content/docs/index.mdx': '',
    'content/docs/install.mdx': '',
    'content/docs/usage.mdx': '',
    'content/docs/usage.cn.mdx': '',
    'content/docs/meta.json': JSON.stringify({
      pages: [
        'index',
        '---Label---',
        'install',
        '...guides',
        '[language]',
        '[Email](mailto:hi@acme.dev)',
        './guides/auth',
        './usage',
        'missing',
      ],
    }),
    'content/docs/guides/index.mdx': '',
    'content/docs/guides/auth.mdx': '',
    'content/docs/guides/meta.json': JSON.stringify({ pages: ['...'] }),
    'content/docs/api/index.mdx': '',
    'content/docs/api/internal.mdx': '',
    'content/docs/api/meta.json': JSON.stringify({ pages: ['!internal'] }),
    'content/docs/[language]/index.mdx': '',
    'content/docs/[language]/meta.json': JSON.stringify({ pages: {} }),
  });

  expect(output.slice(output.indexOf('## Hints'))).toMatchInlineSnapshot(`
    "## Hints

    - \`components/home-page.tsx\` still has its placeholder text, set the \`content\` at its top.
    - \`content/docs/meta.json\` lists \`missing\` in \`pages\`, but its folder has no page or folder of that name. Write it, or remove it from \`pages\` and from the links to it, unless a tool generates it.
    - \`content/docs/meta.json\` sets \`pages\` without \`api\`, so they are hidden from the sidebar. List them, or add \`"..."\` to include the rest.
    - \`gitConfig\` in \`lib/shared.ts\` still points to the repository of Fumadocs. Set it to yours, and \`appName\` to the name of the site."
  `);
});

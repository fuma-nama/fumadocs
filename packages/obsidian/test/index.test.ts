import { afterEach, describe, expect, test, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { remarkInclude } from 'fumadocs-core/mdx-plugins/remark-include';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { VFile } from 'vfile';
import { buildResolver } from '@/build-resolver';
import { buildStorage } from '@/build-storage';
import { obsidian } from '@/index';
import { remarkConvert } from '@/remark/remark-convert';
import * as ObsidianComponents from '@/ui';

const cwd = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(cwd, 'fixtures');
const tempDirs: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('obsidian source', () => {
  test('builds pages directly from a vault', async () => {
    const source = await obsidian({ dir: fixturesDir }).staticSource();
    const pages = source.files
      .filter((file) => file.type === 'page')
      .map((file) => ({ path: file.path, title: file.data.title }))
      .sort((a, b) => a.path.localeCompare(b.path));

    expect(pages).toEqual([
      { path: 'create a link.md', title: 'create a link' },
      { path: 'hello world.md', title: 'hello world' },
      { path: 'Welcome.md', title: 'Welcome' },
    ]);
    expect(source.files.some((file) => file.path === 'Xmas.png')).toBe(false);
  });

  test('resolves Obsidian syntax while compiling in memory', async () => {
    const source = await obsidian({
      dir: fixturesDir,
      url: (file) => `/vault/${file}`,
      // the fixture media does not exist in a public directory
      remarkImageOptions: false,
    }).staticSource();
    const page = source.files.find((file) => file.path === 'Welcome.md');
    if (page?.type !== 'page') throw new Error('expected Welcome.md');

    const renderer = await page.data.load();
    const { body, toc } = await renderer.render({
      ...ObsidianComponents,
      Card: ({ href, children }) => createElement('a', { href }, children),
    });
    const html = renderToStaticMarkup(body);

    expect(html).toContain('href="./create%20a%20link.md"');
    expect(html).toContain('src="/vault/Xmas.png"');
    expect(html).toContain('id="^123d4"');
    expect(html).toContain('Hello World');
    expect(html).not.toContain('<strong>hidden</strong>');
    expect(toc.map((item) => item.url)).toContain('#introduction');
  });

  test('keeps every line of a callout body', async () => {
    const dir = await createTempDir();
    await fs.writeFile(
      path.join(dir, 'page.md'),
      '> [!warning] Title\n> line one\n> line two\n> line three',
    );

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');

    const html = renderToStaticMarkup(
      (await (await page.data.load()).render(ObsidianComponents)).body,
    );
    expect(html).toContain('<p>Title</p>');
    expect(html).toContain('<p>line one\nline two\nline three</p>');
  });

  test('renders a custom callout with a hyphenated type', async () => {
    const dir = await createTempDir();
    await fs.writeFile(
      path.join(dir, 'page.md'),
      '> [!Custom-Question-Type]- Custom title\n> Callout body',
    );

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');

    const html = renderToStaticMarkup(
      (await (await page.data.load()).render(ObsidianComponents)).body,
    );
    expect(html).toContain('<p>Custom title</p>');
  });

  test('keeps Obsidian syntax out of search records', async () => {
    const source = await obsidian({ dir: fixturesDir, remarkImageOptions: false }).staticSource();
    const page = source.files.find((file) => file.path === 'Welcome.md');
    if (page?.type !== 'page') throw new Error('expected Welcome.md');

    const { contents } = await page.data.structuredData();
    expect(contents.map((item) => item.content)).toEqual([
      'This is your new _vault_.',
      'Make a note of something, create a link, or try the Importer!',
      '<Card href="/docs/headless">Hello World</Card>',
      "When you're ready, delete this note and make the vault your own.",
      'traditional Markdown images:',
      'Hello World hello world **hello**\nI love Fumadocs.',
      '#Introduction!!',
      'Alt',
      'Nothing',
    ]);
  });

  test('resolves wikilinks in headings', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'note.md'), '# Note');
    await fs.writeFile(
      path.join(dir, 'page.md'),
      '## Read **[[note|the guide]]**\n\nGo to [[#Read the guide]].',
    );

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');
    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);

    expect(html).toContain('<strong><a href="./note.md">the guide</a></strong>');
    expect(html).toContain('id="read-the-guide"');
    expect(html).toContain('href="#read-the-guide"');
  });

  test('encodes a literal percent in wikilinks to a vault note', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'C%23.md'), '## Details');
    await fs.writeFile(path.join(dir, 'page.md'), '[[C%23#Details|the note]]');

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');
    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);

    expect(html).toContain('<a href="./C%2523.md#details">the note</a>');
  });

  test('keeps a literal question mark encoded in a Markdown link to a note', async () => {
    // Use virtual paths because Windows cannot create a file with a question mark in its name.
    const value = '[Note](./why%3F.md#Details)';
    const storage = buildStorage([
      { path: 'page.md', absolutePath: '/vault/page.md', content: value },
      { path: 'why?.md', absolutePath: '/vault/why?.md', content: '## Details' },
    ]);
    const source = storage.files.get('page.md');
    if (source?.format !== 'content') throw new Error('expected page.md');
    const file = new VFile({ value, data: { source } });
    const processor = unified()
      .use(remarkParse)
      .use(() =>
        remarkConvert({
          resolver: buildResolver(storage),
        }),
      );

    const tree = await processor.run(processor.parse(file), file);

    expect(tree.children[0]).toMatchObject({
      type: 'paragraph',
      children: [{ type: 'link', url: './why%3F.md#details' }],
    });
  });

  test('reads note embeds with a literal percent in the filename', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'C%23.md'), '## Details\n\nEmbedded note text');
    await fs.writeFile(path.join(dir, 'page.md'), '![[C%23#Details]]');

    const source = await obsidian({ dir, remarkPlugins: [remarkInclude] }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');
    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);

    expect(html).toContain('<p>Embedded note text</p>');
  });

  test('resolves wikilinks inside table cells', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'note.md'), '# Note');
    await fs.writeFile(
      path.join(dir, 'page.md'),
      '| Link |\n| --- |\n| **[[note\\|the guide]]** |',
    );

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');
    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);

    expect(html).toContain('<strong><a href="./note.md">the guide</a></strong>');
  });

  test.each([
    ['#R%26D', 'R&D', '#rd', 'rd'],
    ['note.md#R%26D', 'R&D', './note.md#rd', 'rd'],
    ['note.md#C%23%20API', 'C# API', './note.md#c-api', 'c-api'],
  ])('resolves the encoded Markdown heading in %s', async (href, heading, expectedHref, id) => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'note.md'), `## ${heading}`);
    await fs.writeFile(path.join(dir, 'page.md'), `## ${heading}\n\n[Go to the heading](${href})`);

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');
    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);

    expect(html).toContain(`id="${id}"`);
    expect(html).toContain(`href="${expectedHref}"`);
  });

  test('compiles a page once', async () => {
    let compiles = 0;
    const source = await obsidian({
      dir: fixturesDir,
      remarkPlugins: [() => () => void compiles++],
    }).staticSource();
    const page = source.files.find((file) => file.path === 'hello world.md');
    if (page?.type !== 'page') throw new Error('expected hello world.md');

    expect(page.data.title).toBe('hello world');
    await page.data.load();
    await page.data.load();
    expect((await page.data.structuredData()).contents.length).toBeGreaterThan(0);
    expect(compiles).toBe(1);
  });

  test('loads meta.json files', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'index.md'), '# Home');
    await fs.writeFile(path.join(dir, 'meta.json'), '{"title":"Vault"}');

    const source = await obsidian({ dir }).staticSource();
    const meta = source.files.find((file) => file.path === 'meta.json');

    expect(meta?.type).toBe('meta');
    expect(meta?.data.title).toBe('Vault');
  });

  test('renders a callout without a title', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'page.md'), '> [!note]\n> This is the body.');

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');

    const html = renderToStaticMarkup(
      (await (await page.data.load()).render(ObsidianComponents)).body,
    );
    expect(html).toContain('<div class="font-medium prose-no-margin empty:hidden"></div>');
    expect(html).toContain('<p>This is the body.</p></div>');
  });

  test('rebuilds cross-file links after invalidation', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'a.md'), '[[Target]]');
    await fs.writeFile(path.join(dir, 'b.md'), '---\naliases: [Target]\n---\n\n# B');
    const instance = obsidian({ dir });
    const first = await instance.staticSource();
    const firstPage = first.files.find((file) => file.path === 'a.md');
    if (firstPage?.type !== 'page') throw new Error('expected a.md');
    const firstHtml = renderToStaticMarkup((await (await firstPage.data.load()).render()).body);
    expect(firstHtml).toContain('href="./b.md"');

    await fs.writeFile(path.join(dir, 'b.md'), '---\naliases: [Other]\n---\n\n# B');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    instance.invalidateFile(path.join(dir, 'b.md'));
    const second = await instance.staticSource();
    const secondPage = second.files.find((file) => file.path === 'a.md');
    if (secondPage?.type !== 'page') throw new Error('expected a.md');
    const secondHtml = renderToStaticMarkup((await (await secondPage.data.load()).render()).body);

    expect(second).not.toBe(first);
    expect(secondHtml).not.toContain('href="./b.md"');
    expect(secondHtml).toContain('[[Target]]');
  });

  test('tolerates malformed frontmatter without dropping the vault', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'good.md'), '[[Daily]]');
    await fs.writeFile(path.join(dir, 'bad.md'), '---\ntitle: 2024\naliases: Daily\n---\n\n# Bad');

    const source = await obsidian({ dir }).staticSource();
    const pages = source.files.filter((file) => file.type === 'page');
    const bad = pages.find((file) => file.path === 'bad.md');
    const good = pages.find((file) => file.path === 'good.md');
    if (good?.type !== 'page') throw new Error('expected good.md');

    // scalar titles are coerced, string aliases are treated as a single-item list
    expect(bad?.data.title).toBe('2024');
    const html = renderToStaticMarkup((await (await good.data.load()).render()).body);
    expect(html).toContain('href="./bad.md"');
  });

  test('renders block IDs with hyphens', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'page.md'), 'A paragraph. ^my-block\n');

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');
    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);

    expect(html).toContain('id="^my-block"');
    expect(html).not.toContain('^my-block</p>');
  });

  test('keeps a caret inside text', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'page.md'), 'The rate is 10^-3\n\nThe rate is **10**^-3\n');

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');
    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);

    expect(html).toContain('<p>The rate is 10^-3</p>');
    expect(html).toContain('<p>The rate is <strong>10</strong>^-3</p>');
  });

  test('keeps malformed percent-encoded hrefs untouched', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'other.md'), '# Other');
    await fs.writeFile(path.join(dir, 'page.md'), 'see [broken](50%zz) and [fine](other.md)');

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');

    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);
    expect(html).toContain('broken');
    expect(html).toContain('href="./other.md"');
  });

  test('injects image sizes for Next.js Image', async () => {
    const dir = await createTempDir();
    // a 1x1 PNG
    await fs.writeFile(
      path.join(dir, 'img.png'),
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    );
    await fs.writeFile(path.join(dir, 'page.md'), '![[img.png]]');

    const source = await obsidian({
      dir,
      remarkImageOptions: { publicDir: dir },
    }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');

    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);
    expect(html).toContain('src="/img.png"');
    expect(html).toContain('width="1"');
    expect(html).toContain('height="1"');
  });

  test('resolves ambiguous names like Obsidian', async () => {
    const dir = await createTempDir();
    await fs.mkdir(path.join(dir, 'sub'), { recursive: true });
    await fs.writeFile(path.join(dir, 'note.md'), '# Root');
    await fs.writeFile(path.join(dir, 'sub', 'note.md'), '# Nested');
    // an attachment sharing the name of a note
    await fs.writeFile(path.join(dir, 'pic.png'), 'not a real image');
    await fs.writeFile(path.join(dir, 'pic.md'), '# Pic Note');
    await fs.writeFile(path.join(dir, 'page.md'), '[[note]] [[pic]]');

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');

    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);
    // shortest path wins, notes win over attachments
    expect(html).toContain('href="./note.md"');
    expect(html).toContain('href="./pic.md"');
  });

  test('resolves links regardless of case like Obsidian', async () => {
    const dir = await createTempDir();
    await fs.mkdir(path.join(dir, 'Folder'), { recursive: true });
    await fs.writeFile(path.join(dir, 'My Note.md'), '# Note');
    await fs.writeFile(path.join(dir, 'Folder', 'Other.md'), '# Other');
    await fs.writeFile(path.join(dir, 'page.md'), '[[my note]] [[folder/other]]');

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');

    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);
    expect(html).toContain('href="./My%20Note.md"');
    expect(html).toContain('href="./Folder/Other.md"');
  });

  test('reads the callout type and fold marker like Obsidian', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'page.md'), '> [!WARNING]- Folded\n> The body.\n');

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');
    const html = renderToStaticMarkup(
      (await (await page.data.load()).render(ObsidianComponents)).body,
    );

    expect(html).toContain('var(--color-fd-warning');
    expect(html).toContain('<p>Folded</p>');
  });

  test('renders unknown code fence languages as plain text', async () => {
    const dir = await createTempDir();
    await fs.writeFile(
      path.join(dir, 'page.md'),
      '```dataview\nLIST FROM #tag\n```\n\n```ts\nconsole.log(1);\n```\n',
    );

    const source = await obsidian({ dir }).staticSource();
    const page = source.files.find((file) => file.path === 'page.md');
    if (page?.type !== 'page') throw new Error('expected page.md');

    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);
    expect(html).toContain('LIST FROM #tag');
    expect(html).toContain('console');
  });

  test('never reads media files into memory', async () => {
    const mediaFiles: unknown[] = [];
    await obsidian({
      dir: fixturesDir,
      url: (vaultPath, mediaFile) => {
        mediaFiles.push(mediaFile);
        return `/vault/${vaultPath}`;
      },
    }).staticSource();

    expect(mediaFiles.length).toBeGreaterThan(0);
    for (const file of mediaFiles) {
      expect(file).not.toHaveProperty('content');
    }
  });

  test('picks up added and removed files after invalidation', async () => {
    const dir = await createTempDir();
    await fs.writeFile(path.join(dir, 'a.md'), '[[b]]');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const instance = obsidian({ dir });

    const first = await instance.staticSource();
    expect(first.files.some((file) => file.path === 'b.md')).toBe(false);

    const added = path.join(dir, 'b.md');
    await fs.writeFile(added, '# B');
    instance.invalidateFile(added);
    const second = await instance.staticSource();
    const page = second.files.find((file) => file.path === 'a.md');
    if (page?.type !== 'page') throw new Error('expected a.md');

    expect(second.files.some((file) => file.path === 'b.md')).toBe(true);
    const html = renderToStaticMarkup((await (await page.data.load()).render()).body);
    expect(html).toContain('href="./b.md"');

    await fs.rm(added);
    instance.invalidateFile(added);
    const third = await instance.staticSource();
    expect(third.files.some((file) => file.path === 'b.md')).toBe(false);
  });

  test('dynamicSource re-reads files after invalidation', async () => {
    const instance = obsidian({ dir: fixturesDir });
    const dynamic = instance.dynamicSource();
    expect(dynamic.cache).toBe('custom');

    const first = await dynamic.files();
    const welcome = first.find((file) => file.path === 'Welcome.md');
    expect(welcome).toBeDefined();
    expect((await dynamic.files()).find((file) => file.path === 'Welcome.md')).toBe(welcome);

    instance.invalidateFile(path.join(fixturesDir, 'Welcome.md'));
    const second = await dynamic.files();
    expect(second.find((file) => file.path === 'Welcome.md')).not.toBe(welcome);
  });
});

async function createTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'obsidian-source-'));
  tempDirs.push(dir);
  return dir;
}

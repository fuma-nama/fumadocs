import { expect, test } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { remark } from 'remark';
import remarkMdx from 'remark-mdx';
import remarkDirective from 'remark-directive';
import { VFile } from 'vfile';
import {
  extractCodeRegion,
  remarkInclude,
  type RemarkIncludeOptions,
} from '@/mdx-plugins/remark-include';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/remark-include');

async function include(value: string, options?: RemarkIncludeOptions, data: VFile['data'] = {}) {
  const file = new VFile({ path: path.join(dir, 'page.mdx'), value, data });
  return String(
    await remark().use(remarkMdx).use(remarkDirective).use(remarkInclude, options).process(file),
  );
}

test('includes content, sections & code regions', async () => {
  const value = await fs.readFile(path.join(dir, 'index.mdx'), 'utf-8');

  await expect(await include(value)).toMatchFileSnapshot('fixtures/remark-include/index.out.mdx');
});

test.each([
  '<include>./steps.mdx#install</include>',
  '<include heading="Install">./steps.mdx</include>',
])('ends a section with the component around its heading: %s', async (value) => {
  const out = await include(value);

  expect(out).toContain('install-marker');
  expect(out).toContain('install-options-marker');
  expect(out).not.toContain('configure-marker');
  expect(await include('<include>./steps.mdx#configure-1</include>')).toContain('after-marker');
});

test('extracts a section by its heading ID', async () => {
  // a custom ID counts as a duplicate
  const out = await include('<include>./sections.md#usage-2</include>');

  expect(out).toContain('second-usage-marker');
  expect(out).toContain('options-marker');
  expect(out).not.toContain('first-usage-marker');
  expect(out).not.toContain('end-marker');
});

test.each([
  ['<include heading="1. Install `app.ts`">./headings.mdx</include>', ['install-marker']],
  ['::include[./headings.mdx]{heading="1. Install `app.ts`"}', ['install-marker']],
  ['<include heading="C# setup [#csharp]">./headings.mdx</include>', ['csharp-marker']],
  [
    '<include heading="Use <Element /> with `<T>` [#element]">./headings.mdx</include>',
    ['element-marker'],
  ],
  [
    '::include[./headings.mdx]{heading="Use <Element /> with `<T>` [#element]"}',
    ['element-marker'],
  ],
  [
    '<include heading="Deploy on **{props.framework}**">./headings.mdx</include>',
    ['deploy-marker'],
  ],
  // the first one of the same text, with its sub-headings
  [
    '<include heading="Changelog [!toc]">./headings.mdx</include>',
    ['changelog-marker', 'usage-marker'],
  ],
  ['<include>./headings.mdx#old-changelog</include>', ['old-marker']],
])('extracts a section by its heading as written: %s', async (value, markers) => {
  expect((await include(value)).match(/\w+-marker/g)).toEqual(markers);
});

test('throws for a missing heading', async () => {
  // the ID is a part of the heading
  await expect(include('<include heading="C# setup">./headings.mdx</include>')).rejects.toThrow(
    'Cannot find heading "C# setup"',
  );
});

test('parses included files with the processor of their format', async () => {
  const value = '<include>./comment.md</include>';
  await expect(include(value)).rejects.toThrow();

  const md = remark();
  expect(
    await include(value, {
      getProcessor: (format) => (format === 'md' ? md : remark().use(remarkMdx)),
    }),
  ).toContain('<!-- an HTML comment, invalid in MDX -->');
});

test('adds included files as dependencies of the compiler', async () => {
  const dependencies: string[] = [];
  await include('<include>./test.mdx</include>\n\n<include>./code.ts#a</include>', undefined, {
    _compiler: { addDependency: (file) => dependencies.push(file) },
  });

  expect(dependencies.sort()).toEqual([path.join(dir, 'code.ts'), path.join(dir, 'test.mdx')]);
});

test('rejects circular includes', async () => {
  await expect(include('<include>./cycle-a.mdx</include>')).rejects.toThrow(/Circular include/);
});

test('extracts a code region that contains named nested regions', () => {
  const code = [
    '// #region outer',
    'a',
    '// #region inner',
    'b',
    '// #endregion inner',
    'c',
    '// #endregion',
  ].join('\n');

  expect(extractCodeRegion(code, 'outer')).toBe('a\nb\nc');
  expect(extractCodeRegion(code, 'inner')).toBe('b');
});

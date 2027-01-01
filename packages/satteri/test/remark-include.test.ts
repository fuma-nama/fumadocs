import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compileMdx } from '@/compile';
import { applySatteriPreset } from '@/preset';
import { remarkInclude } from '@/remark-include';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/remark-include');
const entryPath = path.join(fixtures, 'entry.mdx');

async function compile(source: string, data: Record<string, unknown> = {}) {
  const options = await applySatteriPreset({
    preset: 'minimal',
    data,
    mdastPlugins: [remarkInclude()],
  })('bundler');

  return compileMdx({ source, filePath: entryPath, options });
}

describe('remark-include', () => {
  it('includes a markdown file, stripping its frontmatter', async () => {
    const { code } = await compile('# Entry\n\n<include>./content.mdx</include>');

    expect(code).toContain('Content Heading');
    expect(code).toContain('bold-marker');
    // frontmatter of the included file must not leak in
    expect(code).not.toContain('Included Doc');
  });

  it('supports the :::include container directive', async () => {
    const { code } = await compile(':::include\n./content.mdx\n:::');

    expect(code).toContain('bold-marker');
  });

  it('supports the ::include leaf directive', async () => {
    const { code } = await compile('::include[./content.mdx]');

    expect(code).toContain('bold-marker');
  });

  it('extracts a section by generated heading slug', async () => {
    const { code } = await compile('<include>./sections.mdx#usage</include>');

    expect(code).toContain('usage-marker');
    expect(code).toContain('more-usage-marker');
    expect(code).toContain('usage-options-marker');
    expect(code).not.toContain('setup-marker');
    expect(code).not.toContain('setup-1-marker');
  });

  it('extracts a section by custom heading id', async () => {
    const { code } = await compile('<include>./sections.mdx#setup</include>');

    expect(code).toContain('setup-marker');
    expect(code).not.toContain('usage-marker');
    // a custom ID counts as a duplicate
    expect((await compile('<include>./sections.mdx#setup-1</include>')).code).toContain(
      'setup-1-marker',
    );
  });

  it.each([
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
    ['<include>./nested-heading.mdx</include>', ['csharp-marker']],
  ])('extracts a section by its heading as written: %s', async (source, markers) => {
    const { code } = await compile(source);

    expect(code.match(/\w+-marker/g)).toEqual(markers);
  });

  it('throws for a missing heading', async () => {
    // the ID is a part of the heading
    await expect(compile('<include heading="C# setup">./headings.mdx</include>')).rejects.toThrow(
      'Cannot find heading "C# setup"',
    );
  });

  it.each([
    '<include>./steps.mdx#install</include>',
    '<include heading="Install">./steps.mdx</include>',
  ])('extracts a section by the heading in a component: %s', async (value) => {
    const { code } = await compile(value);

    expect(code).toContain('install-marker');
    expect(code).toContain('install-options-marker');
    expect(code).not.toContain('configure-marker');
    expect(code).not.toContain('after-marker');
    // headings in components count towards duplicates, like in `remarkHeading`
    expect((await compile('<include>./steps.mdx#configure-1</include>')).code).toContain(
      'after-marker',
    );
  });

  it('extracts a section wrapped in a <section> tag', async () => {
    const { code } = await compile('<include>./sections.mdx#custom</include>');

    expect(code).toContain('custom-marker');
    expect(code).not.toContain('usage-marker');
  });

  it('throws a descriptive error for a missing section', async () => {
    await expect(compile('<include>./sections.mdx#missing</include>')).rejects.toThrow(
      /Cannot find section missing/,
    );
  });

  it('includes a non-markdown file as a code block', async () => {
    const { code } = await compile('<include>./code.ts</include>');

    expect(code).toContain('language-ts');
    expect(code).toContain('main-marker');
  });

  it('adds no blank line after the code of a file', async () => {
    const { code } = await compile('<include>./code.ts</include>');

    expect(code).toContain('export const other = 1;\\n"');
  });

  it('overrides the code block language with the lang attribute', async () => {
    const { code } = await compile('<include lang="js">./content.mdx</include>');

    // lang forces code mode even for markdown files
    expect(code).toContain('language-js');
    expect(code).toContain('bold-marker');
  });

  it('extracts VS Code-style regions from code files', async () => {
    const { code } = await compile('<include>./code.ts#setup</include>');

    expect(code).toContain('region-marker');
    expect(code).not.toContain('main-marker');
    expect(code).not.toContain('#region');
  });

  it('throws for an unknown region', async () => {
    await expect(compile('<include>./code.ts#nope</include>')).rejects.toThrow(
      /Region "nope" not found/,
    );
  });

  it('resolves nested includes relative to the file containing them', async () => {
    const { code } = await compile('<include>./nested/inner.mdx</include>');

    expect(code).toContain('inner-marker');
    // deep.md sits next to inner.mdx, not next to the entry file
    expect(code).toContain('deep-marker');
  });

  it('embeds nested code includes as fenced blocks', async () => {
    const { code } = await compile('<include>./with-code.mdx</include>');

    expect(code).toContain('before-code-marker');
    expect(code).toContain('region-marker');
    expect(code).toContain('language-ts');
  });

  it('keeps nested includes inside their list item', async () => {
    const { code } = await compile('<include>./nested-list.mdx</include>');

    expect(code).toContain('export const one = 1;\\nexport const two = 2;');
    expect(code.match(/_jsxs?\(_components\.ol,/g)).toHaveLength(1);
    expect(code).not.toContain('start:');
  });

  it('keeps the nesting of lists in an indented section', async () => {
    const { code } = await compile('<include>./indented-section.mdx#indented</include>');
    const { code: expected } = await compile('- parent\n  - child\n- sibling');

    expect(code).toBe(expected);
  });

  it('keeps the content of a section in a blockquote', async () => {
    const { code } = await compile('<include>./quoted.mdx#install</include>');

    expect(code).toContain('quoted-marker');
    expect(code).not.toContain('blockquote');
  });

  it('keeps a section on one line in a paragraph', async () => {
    const { code } = await compile('<include>./mixed-section.mdx#inline</include>');
    const { code: expected } = await compile('An *inline* section.');

    expect(code).toBe(expected);
  });

  it('keeps the indentation of code indented less than its section', async () => {
    const { code } = await compile('<include>./mixed-section.mdx#mixed</include>');

    expect(code).toContain('\\n  print(');
  });

  it('rejects circular includes instead of hanging', async () => {
    await expect(compile('<include>./cycle-a.mdx</include>')).rejects.toThrow(/Circular include/);
  });

  it('wraps read failures with the include path', async () => {
    await expect(compile('<include>./does-not-exist.mdx</include>')).rejects.toThrow(
      /failed to read file .*does-not-exist\.mdx/,
    );
  });

  it('reports every included file as a compiler dependency', async () => {
    const dependencies: string[] = [];
    await compile('<include>./nested/inner.mdx</include>', {
      _compiler: { addDependency: (file: string) => dependencies.push(file) },
    });

    expect(dependencies).toContain(path.join(fixtures, 'nested/inner.mdx'));
    expect(dependencies).toContain(path.join(fixtures, 'nested/deep.md'));
  });

  it('resolves from the configured cwd when the cwd attribute is set', async () => {
    const options = await applySatteriPreset({
      preset: 'minimal',
      mdastPlugins: [remarkInclude({ cwd: fixtures })],
    })('bundler');

    const { code } = await compileMdx({
      source: '<include cwd>./content.mdx</include>',
      filePath: path.join(fixtures, 'nested/entry.mdx'),
      options,
    });

    expect(code).toContain('bold-marker');
  });
});

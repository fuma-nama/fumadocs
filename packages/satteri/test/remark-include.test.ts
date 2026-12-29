import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MdastNode, PluginFactoryContext } from 'satteri';
import { describe, expect, it } from 'vitest';
import { compileMdx } from '@/compile';
import type { HeadingHook } from '@/index';
import { applySatteriPreset } from '@/preset';
import { remarkInclude } from '@/remark-include';
import { remarkSteps } from '@/remark-steps';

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

/** `[pin]` gives a heading the ID `pinned` and `[new]` marks it, in text at any depth */
const tagHook: HeadingHook<MdastNode> = (heading, ctx) => {
  const visit = (node: MdastNode) => {
    if ('children' in node) for (const child of node.children) visit(child as MdastNode);
    if (node.type !== 'text') return;
    const text = ctx.text(node);
    const tag = / \[(pin|new)]/.exec(text);
    if (!tag) return;
    if (tag[1] === 'pin') ctx.properties.id = 'pinned';
    else ctx.properties['data-new'] = true;
    ctx.setText(node, text.replace(tag[0], ''));
  };
  visit(heading);
};

/** the attributes of the headings of a compiled page */
async function compiledHeadings(source: string) {
  const headings: unknown[] = [];
  const options = await applySatteriPreset({
    features: { headingAttributes: true },
    mdastPlugins: [
      (factory: PluginFactoryContext) => {
        (factory.data.headingHooks ??= []).push(tagHook);
      },
    ],
    hastPlugins: [
      {
        name: 'collect',
        element: {
          filter: ['h2'],
          visit(node) {
            headings.push({ ...node.properties });
          },
        },
      },
    ],
  })('bundler');

  await compileMdx({
    source,
    filePath: entryPath,
    // the include plugin runs first, like in Fumadocs MDX
    options: { ...options, mdastPlugins: [remarkInclude(), ...options.mdastPlugins!] },
  });
  return headings as { id: string }[];
}

describe('remark-include', () => {
  it.each([
    ['a hook sets', 0],
    ['of a heading a hook edits inside bold', 1],
    ['written next to the ID a hook sets', 2],
    ['written next to an ID attribute', 3],
    // the page leaves edits inside bold out of an ID, so "Setup" is the ID of the hidden heading
    ['that a heading edited inside bold does not take', 4],
  ])('finds a heading by the ID %s', async (_, index) => {
    const page = await compiledHeadings(await readFile(path.join(fixtures, 'tags.mdx'), 'utf-8'));
    const heading = page[index]!;

    expect(await compiledHeadings(`<include>./tags.mdx#${heading.id}</include>`)).toEqual([
      heading,
    ]);
  });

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

  it('extracts a section by the ID of its heading on the page', async () => {
    const options = await applySatteriPreset({ mdastPlugins: [remarkSteps()] })('bundler');

    for (const [id, marker] of [
      ['configure-appts', 'configure-marker'],
      ['пускане', 'run-marker'],
      ['deploy', 'deploy-marker'],
      ['changelog', 'changelog-marker'],
      ['options', 'options-marker'],
      ['install', 'install-marker'],
      // a repeated title
      ['install-1', 'second-marker'],
      // the ID of the authored text
      ['1-install', 'install-marker'],
      ['deploy-step', 'deploy-marker'],
      ['changelog-toc', 'changelog-marker'],
    ]) {
      const { code } = await compileMdx({
        source: `<include>./steps.mdx#${id}</include>`,
        filePath: entryPath,
        // the include plugin runs first, like in Fumadocs MDX
        options: { ...options, mdastPlugins: [remarkInclude(), ...options.mdastPlugins!] },
      });

      expect([...new Set(code.match(/[a-z]+-marker/g))], id).toEqual([marker]);
    }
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

import { describe, expect, it } from 'vitest';
import { compileMdx } from '@/compile';
import { applySatteriPreset } from '@/preset';

async function compile(source: string) {
  const options = await applySatteriPreset({
    rehypeCodeOptions: false,
    // search records contain the text of headings
    remarkStructureOptions: false,
  })('bundler');
  const { code } = await compileMdx({ source, filePath: '/test.mdx', options });
  return code;
}

// The toc is emitted as an `mdxjsEsm` node prepended to the document root, so
// the export appears near the top of the module and is pretty-printed across
// multiple lines by the MDX compiler.
const TocExportRegex = /export const toc = (\[[^]*?\]);/;

function tocExport(code: string) {
  const match = TocExportRegex.exec(code);
  expect(match).not.toBeNull();
  return match![1]!;
}

/** The compiled module without the toc export — the rendered page body. */
function withoutToc(code: string) {
  return code.replace(TocExportRegex, '');
}

describe('rehype-toc', () => {
  it('exports toc from rendered headings', async () => {
    const code = await compile('## One\n\n## Two');

    expect(tocExport(code)).toMatchInlineSnapshot(`
      "[{
          title: _jsx(_Fragment, { children: "One" }),
          url: "#one",
          depth: 2
      }, {
          title: _jsx(_Fragment, { children: "Two" }),
          url: "#two",
          depth: 2
      }]"
    `);
  });

  it('keeps elements with expressions in headings', async () => {
    const code = await compile('## A ![icon](./icon.png) <Badge value={1} /> <Badge text="b" />');

    expect(tocExport(code)).toMatchInlineSnapshot(`
      "[{
          title: _jsxs(_Fragment, { children: [
              "A ",
              _jsx("img", {
                  alt: "icon",
                  src: __img0
              }),
              " ",
              _jsx(Badge, { value: 1 }),
              " ",
              _jsx(Badge, { text: "b" })
          ] }),
          url: "#a-icon--",
          depth: 2
      }]"
    `);
  });

  it('excludes [!toc] headings and strips the tag from output', async () => {
    const code = await compile('## Visible\n\n## Hidden [!toc]');
    const rendered = withoutToc(code);

    expect(tocExport(code)).toMatchInlineSnapshot(`
      "[{
          title: _jsx(_Fragment, { children: "Visible" }),
          url: "#visible",
          depth: 2
      }]"
    `);
    expect(rendered).toContain('"Hidden"');
    expect(rendered).not.toContain('[!toc]');
  });

  it('keeps [toc] headings in toc but removes them from output', async () => {
    const code = await compile('## Toc Only [toc]\n\n## Normal');
    const rendered = withoutToc(code);

    expect(tocExport(code)).toMatchInlineSnapshot(`
      "[{
          title: _jsx(_Fragment, { children: "Toc Only" }),
          url: "#toc-only",
          depth: 2
      }, {
          title: _jsx(_Fragment, { children: "Normal" }),
          url: "#normal",
          depth: 2
      }]"
    `);
    // the heading element itself is removed from the page
    expect(rendered).not.toContain('Toc Only');
  });

  it('leaves markers out of IDs and search records', async () => {
    const options = await applySatteriPreset({ rehypeCodeOptions: false })('bundler');
    const { code, data } = await compileMdx({
      source: '## Changelog [!toc]\n\n## API Reference [toc]\n\n## Use `[!toc]`\n',
      filePath: '/test.mdx',
      options,
    });

    expect(code).toContain('id: "changelog"');
    expect(data.structuredData?.headings).toEqual([
      { id: 'changelog', content: 'Changelog' },
      { id: 'api-reference', content: 'API Reference' },
      { id: 'use-toc', content: 'Use `[!toc]`' },
    ]);
  });
});

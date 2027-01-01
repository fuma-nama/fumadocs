import { expect, test, vi } from 'vitest';
import type { PluggableList } from 'unified';
import fs from 'node:fs/promises';
import path from 'node:path';
import { remark } from 'remark';
import {
  parseCodeBlockAttributes,
  rehypeHeading,
  rehypeToc,
  remarkCodeTab,
  remarkDirectiveAdmonition,
  remarkHeading,
  remarkImage,
  remarkMdxFiles,
  remarkMdxMermaid,
  remarkNpm,
  remarkStructure,
  structure,
} from '@/mdx-plugins';
import { fileURLToPath } from 'node:url';
import remarkMdx from 'remark-mdx';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import type { RehypeTOCItemType } from '@/mdx-plugins/rehype-toc';
import type { StructuredData } from '@/mdx-plugins/remark-structure';
import { createProcessor } from '@mdx-js/mdx';
import { remarkSteps } from '@/mdx-plugins/remark-steps';
import { remarkTypeScriptToJavaScript } from '@/mdx-plugins/remark-ts2js';
import type { ReactNode } from 'react';
import remarkDirective from 'remark-directive';
import { remarkLLMs } from '@/mdx-plugins/remark-llms';
import type { Heading, Nodes, Root, RootContent } from 'mdast';
import type { MdxJsxFlowElement } from 'mdast-util-mdx';
import { VFile } from 'vfile';
import {
  createStringifier,
  embedSource,
  type Replacement,
  replaceSource,
} from '@/mdx-plugins/stringifier';
import { walk } from '@/mdx-plugins/utils';
import {
  readStructuredData,
  renderStructuredData,
  type StructuredRecords,
} from '../../shared/structured-data';

const cwd = path.dirname(fileURLToPath(import.meta.url));

test('Remark Heading', async () => {
  const file = path.resolve(cwd, './fixtures/remark-heading.md');
  const content = await fs.readFile(file);

  const result = await remark().use(remarkHeading).process(content);

  await expect(result.data.toc).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/remark-heading.output.json'),
  );
});

test('Remark Heading: custom IDs count as duplicates', async () => {
  const { compile, run } = await import('@mdx-js/mdx');
  const runtime = await import('react/jsx-runtime');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const file = await remark()
    .use(remarkHeading)
    .process('## Intro [#setup]\n\n## Setup\n\n## Setup\n\n## API\n\n## API [#api-1]\n\n## API\n');
  expect(file.data.toc!.map((item) => item.url)).toEqual([
    '#setup',
    '#setup-1',
    '#setup-2',
    '#api',
    '#api-1',
    '#api-2',
  ]);

  // also when slugging the headings with expressions
  const code = await compile(
    {
      value: '## Intro [#setup]\n\n## Setup\n\n## Setup {props.n}\n',
      data: { unstable_runtimeOutputs: true },
    },
    {
      outputFormat: 'function-body',
      baseUrl: import.meta.url,
      remarkPlugins: [remarkHeading],
      rehypePlugins: [rehypeHeading],
    },
  );
  const html = renderToStaticMarkup(
    runtime.jsx((await run(String(code), runtime as never)).default, {}),
  );
  expect(Array.from(html.matchAll(/id="(.+?)"/g), (match) => match[1])).toEqual([
    'setup',
    'setup-1',
    'setup-2',
  ]);
});

test('Remark Structure: Markdown of headings', () => {
  expect(structure('## The `code` Title [#title]\n\ntext').headings).toEqual([
    { id: 'title', content: 'The `code` Title' },
  ]);
});

test('Remark LLMs: heading IDs', async () => {
  const stringify = async (headingIds: boolean) => {
    const result = await remark()
      .use(remarkMdx)
      .use(remarkHeading)
      .use(remarkLLMs, { _data: true, headingIds })
      .process('# Title\n\n## Custom [#custom]\n');
    return result.data.markdown;
  };

  expect(await stringify(true)).toBe('# Title [#title]\n\n## Custom [#custom]\n');
  expect(await stringify(false)).toBe('# Title\n\n## Custom\n');
});

test('Remark Mdx Files', async () => {
  const file = path.resolve(cwd, './fixtures/remark-mdx-files.mdx');
  const content = await fs.readFile(file);

  const result = await remark().use(remarkMdx).use(remarkMdxFiles).process({
    path: file,
    value: content,
  });
  await expect(String(result.value)).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/remark-mdx-files.output.mdx'),
  );
});

test('Remark Mdx Files: auto files in Markdown output', async () => {
  const file = new VFile({
    path: path.resolve(cwd, './fixtures/page.mdx'),
    value: '<auto-files dir="page-trees" pattern="basic.tree.json" />\n',
  });
  const processor = remark().use(remarkMdx).use(remarkMdxFiles).use(remarkLLMs, { _data: true });
  await processor.run(processor.parse(file), file);

  expect(file.data.markdown).toBe('```\nbasic.tree.json\n```\n');
});

test('Remark Structure', async () => {
  const content = await fs.readFile(path.resolve(cwd, './fixtures/remark-structure.mdx'));
  const result = await remark()
    .use(remarkGfm)
    .use(remarkMdx)
    .use(remarkHeading)
    .use(remarkStructure)
    .process(content);

  await expect(JSON.stringify(result.data.structuredData, null, 2)).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/remark-structure.output.json'),
  );
});

test('Remark Structure: records authored content only', async () => {
  // a paragraph inserted by a plugin has no source
  const insert = () => (tree: Root) => {
    tree.children.push({ type: 'paragraph', children: [{ type: 'text', value: 'Generated' }] });
  };

  const file = new VFile({
    value: '<Callout>Read the **guide** first.</Callout>\n',
    path: path.resolve(cwd, './fixtures/page.mdx'),
  });
  await createProcessor({ remarkPlugins: [insert, remarkStructure] }).process(file);

  expect(file.data.structuredData?.contents).toEqual([
    { heading: undefined, content: '<Callout>Read the **guide** first.</Callout>' },
  ]);
});

test('Remark Structure: embedded content and elements in records', async () => {
  const file = new VFile({
    value: '> Before\n>\n> <Embed />\n\nSee <Badge>**new**</Badge> feature.\n',
    path: path.resolve(cwd, './fixtures/page.mdx'),
  });
  const processor = remark()
    .use(remarkMdx)
    .use(() => (tree: Root, file: VFile) => {
      walk<Nodes>(tree, (node) => {
        if (node.type !== 'mdxJsxFlowElement' || node.name !== 'Embed') return;
        const source = 'Embedded *text*.';
        const { children } = remark().parse(source);
        embedSource(file, node, source, children);
        Object.assign(node, { type: 'root', children });
      });
    })
    .use(remarkStructure);
  await processor.run(processor.parse(file), file);

  // the embedded paragraph is in the record of its blockquote, elements become their Markdown content
  expect(file.data.structuredData?.contents).toEqual([
    { heading: undefined, content: '> Before\n>\n> Embedded *text*.' },
    { heading: undefined, content: 'See **new** feature.' },
  ]);
});

test('Remark Structure: a record per table row', () => {
  const { contents } = structure('| a | b |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |');

  expect(contents).toMatchInlineSnapshot(`
    [
      {
        "content": "| a   | b   |
    | --- | --- |
    | 1   | 2   |",
        "heading": undefined,
        "table": "table-0",
      },
      {
        "content": "| a   | b   |
    | --- | --- |
    | 3   | 4   |",
        "heading": undefined,
        "table": "table-0",
      },
    ]
  `);
});

test('Remark Code Tab: tab names keep records intact', async () => {
  const value = 'First paragraph.\n\n```ts tab="[npm](https://npmjs.com) <Icon />"\nnpm i\n```\n';
  const file = new VFile({ value, path: path.resolve(cwd, './fixtures/page.mdx') });
  const processor = remark()
    .use(remarkMdx)
    .use(remarkCodeTab, { parseMdx: true })
    .use(remarkStructure);
  await processor.run(processor.parse(file), file);

  expect(file.data.structuredData?.contents).toEqual([
    { heading: undefined, content: 'First paragraph.' },
  ]);
});

test('Remark Admonition', async () => {
  const content = await fs.readFile(path.resolve(cwd, './fixtures/remark-admonition.md'));
  const processor = remark().use(remarkMdx).use(remarkDirective).use(remarkDirectiveAdmonition);
  let tree = processor.parse(content);
  tree = await processor.run(tree);

  await expect(tree).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/remark-admonition.output.json'),
  );
});

test('Remark Directive Admonition: authored directive in Markdown output', async () => {
  const value = ':::tip[A `title`]\n\nHello World\n\n:::\n';
  const file = new VFile({ value, data: { unstable_runtimeOutputs: true } });
  const processor = remark()
    .use(remarkMdx)
    .use(remarkDirective)
    .use(remarkDirectiveAdmonition)
    .use(remarkLLMs, { _data: true });
  await processor.run(processor.parse(file), file);

  expect(file.data.markdown).toBe(value);
});

test('Remark Steps', async () => {
  const content = await fs.readFile(path.resolve(cwd, './fixtures/remark-steps.md'));
  const processor = remark().use(remarkSteps).use(remarkMdx);
  const result = await processor.process(content);

  await expect(result.value).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/remark-steps.output.md'),
  );
});

test('Remark Steps: a step title that starts with inline content', async () => {
  const processor = remark().use(remarkSteps).use(remarkMdx);
  const result = await processor.process(
    '## 1. Plain\n\ncontent\n\n## 2. `npm install`\n\ncontent\n\n## 3. **Configure** it\n\ncontent\n',
  );

  expect(String(result.value)).toMatchInlineSnapshot(`
    "<div className="fd-steps">
      <div className="fd-step">
        ## Plain

        content
      </div>

      <div className="fd-step">
        ## \`npm install\`

        content
      </div>

      <div className="fd-step">
        ## **Configure** it

        content
      </div>
    </div>
    "
  `);
});

test('Remark Steps: tags in neither IDs nor search records', async () => {
  const file = new VFile(
    '### Install [step]\n\nRun it.\n\n### Configure [step] [#config]\n\n> ### Quoted [step]\n',
  );
  const processor = remark()
    .use(remarkHeading)
    .use(remarkSteps)
    .use(remarkStructure)
    .use(remarkLLMs, { _data: true });
  await processor.run(processor.parse(file), file);

  expect(file.data.structuredData).toEqual({
    headings: [
      { id: 'install', content: 'Install' },
      { id: 'config', content: 'Configure' },
    ],
    contents: [
      { heading: 'install', content: 'Run it.' },
      { heading: 'config', content: '> ### Quoted' },
    ],
  });
  expect(file.data.markdown).toBe(
    '### Install [step] [#install]\n\nRun it.\n\n### Configure [step] [#config]\n\n> ### Quoted [step] [#quoted]\n',
  );
});

test('Remark Image: With Path', async () => {
  const file = path.resolve(cwd, './fixtures/remark-image.md');
  const content = await fs.readFile(file);
  const processor = remark().use(remarkImage, { publicDir: path.resolve(cwd, './fixtures') });

  const result = await processor.run(processor.parse(content), {
    path: file,
  });

  await expect(result).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/remark-image.output.json'),
  );
});

test('Remark Image: Without Import', async () => {
  const content = await fs.readFile(path.resolve(cwd, './fixtures/remark-image.md'));
  const processor = remark().use(remarkImage, {
    publicDir: path.resolve(cwd, './fixtures'),
    useImport: false,
  });

  const result = await processor.run(processor.parse(content));
  await expect(result).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/remark-image-without-import.output.json'),
  );
});

test('Remark Image: `publicDir` with URL', async () => {
  const content = await fs.readFile(path.resolve(cwd, './fixtures/remark-image-public-dir.md'));
  const processor = remark().use(remarkImage, {
    publicDir: 'https://fumadocs.dev',
    useImport: false,
  });

  const result = await processor.run(processor.parse(content));
  await expect(result).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/remark-image-public-dir.output.json'),
  );
});

test('Remark Image: measure a local image with a query and fragment', async () => {
  const url = '/test.png?v=2#preview';
  const processor = remark().use(remarkImage, {
    publicDir: path.resolve(cwd, './fixtures'),
    useImport: false,
  });
  const result = await processor.run(processor.parse(`![image](${url})`));
  expect(result.children[0]).toMatchObject({
    children: [{ data: { hProperties: { src: url, width: '1299', height: '731' } } }],
  });
});

test('Remark Image: keep an unmeasurable SVG with a query', async () => {
  const url = '/missing.svg?v=2';
  const processor = remark().use(remarkImage, {
    publicDir: path.resolve(cwd, './fixtures'),
    useImport: false,
  });
  const result = await processor.run(processor.parse(`![image](${url})`));
  expect(result.children[0]).toMatchObject({ children: [{ type: 'image', url }] });
});

test('Remark Image: data URL', async () => {
  const url = 'data:image/png,%89PNG';
  const processor = remark().use(remarkImage, { publicDir: path.resolve(cwd, './fixtures') });
  const tree = await processor.run(processor.parse(`![dot](${url})`), {
    path: path.resolve(cwd, './fixtures/page.md'),
  });

  expect(tree.children).toMatchObject([{ type: 'paragraph', children: [{ type: 'image', url }] }]);
});

test('Remark Image: percent-encoded URLs', async () => {
  const run = async (url: string, options: object = {}) => {
    const processor = remark().use(remarkImage, {
      publicDir: path.resolve(cwd, './fixtures'),
      ...options,
    });
    return processor.run(processor.parse(`![image](${url})`), {
      path: path.resolve(cwd, './fixtures/page.md'),
    });
  };
  const imported = (file: string) => ({
    data: { estree: { body: [{ source: { value: file } }] } },
  });

  expect((await run('./my%20image.png')).children[0]).toMatchObject(imported('./my image.png'));
  expect((await run('/100%25.png')).children[0]).toMatchObject(imported('./100%.png'));
  expect((await run('./100%.png')).children[0]).toMatchObject(imported('./100%.png'));

  // external URLs are requested & rendered as written
  const fetchMock = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(
      async () => new Response(await fs.readFile(path.resolve(cwd, './fixtures/test.png'))),
    );
  try {
    const cdn = await run('/logo.png?v=2#preview', { publicDir: 'https://example.com/images' });
    expect(cdn.children[0]).toMatchObject({
      children: [
        { data: { hProperties: { src: 'https://example.com/images/logo.png?v=2#preview' } } },
      ],
    });
    for (const url of ['https://example.com/100%25-green', 'https://example.com/100%-green']) {
      expect((await run(url)).children[0]).toMatchObject({
        children: [{ type: 'image', data: { hProperties: { src: url } } }],
      });
    }
  } finally {
    fetchMock.mockRestore();
  }

  await expect(run('https://')).rejects.toThrow();
  expect((await run('https://', { onError: 'hide' })).children).toMatchObject([{ children: [] }]);
});

test('Remark Image: hidden images', async () => {
  const value = 'A ![a](./missing.png) B ![b](./missing.png) C ![ref][r]\n\n[r]: ./missing.png\n';
  const run = async (options: object) => {
    const file = new VFile({ value, path: path.resolve(cwd, './fixtures/page.md') });
    const processor = remark()
      .use(remarkImage, { publicDir: path.resolve(cwd, './fixtures'), ...options })
      .use(remarkStructure);
    const tree = await processor.run(processor.parse(file), file);
    return { tree, contents: file.data.structuredData?.contents };
  };

  // images are never in search records
  const replaced = await run({});
  expect(replaced.contents).toEqual([{ heading: undefined, content: 'A  B  C' }]);

  const hidden = await run({ useImport: false, onError: 'hide' });
  expect(hidden.contents).toEqual([{ heading: undefined, content: 'A  B  C' }]);
  expect(hidden.tree.children[0]).toMatchObject({
    children: [{ value: 'A ' }, { value: ' B ' }, { value: ' C ' }, { type: 'imageReference' }],
  });
});

test('Remark Image: images in embedded content', async () => {
  const embedded = 'With ![image](./test.png).\n';
  const file = new VFile({
    value: 'Intro text.\n\nINCLUDE\n',
    path: path.resolve(cwd, './fixtures/page.md'),
  });
  const processor = remark()
    .use(() => (tree: Root) => {
      const content = remark().parse(embedded).children;
      embedSource(file, tree.children[1], embedded, content);
      tree.children.splice(1, 1, ...content);
    })
    .use(remarkImage, { publicDir: path.resolve(cwd, './fixtures') })
    .use(remarkStructure);
  const tree = await processor.run(processor.parse(file), file);

  expect(file.data.structuredData?.contents).toEqual([
    { heading: undefined, content: 'Intro text.' },
    { heading: undefined, content: 'With .' },
  ]);
  const s = createStringifier(file, undefined, () => 'URL');
  expect(s.stringify(tree)).toBe('Intro text.\n\nWith ![image](<URL>).\n');
});

test('converts mermaid codeblock to MDX Mermaid component', async () => {
  const content = await fs.readFile(path.resolve(cwd, './fixtures/remark-mdx-mermaid.md'));
  const result = await remark().use(remarkMdxMermaid).use(remarkMdx).process(content);

  await expect(result.value).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/remark-mdx-mermaid.output.mdx'),
  );
});

test('Rehype Toc', async () => {
  const content = await fs.readFile(path.resolve(cwd, './fixtures/rehype-toc.md'));

  const processor = createProcessor({
    remarkPlugins: [remarkHeading],
    rehypePlugins: [rehypeToc],
  });
  const result = await processor.process({ value: content });

  await expect(result.value).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/rehype-toc.output.js'),
  );
});

test('Rehype Toc: step numbers survive rehype-raw', async () => {
  // `remarkSteps` sets `data-fd-step` as a number. `rehype-raw` re-parses the
  // tree from HTML, which turns it into the canonical `dataFdStep` string.
  const content = '### 1. Install\n\n<span>inline html</span>\n\n### 2. Configure\n\ndone';
  const steps = async (withRaw: boolean) => {
    let toc: RehypeTOCItemType[] | undefined;
    const processor = remark()
      .use(remarkHeading)
      .use(remarkSteps)
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(withRaw ? [rehypeRaw] : [])
      .use(rehypeToc, { exportToc: { as: 'data' } })
      .use(() => (_tree, file) => {
        toc = file.data.rehypeToc;
      });
    await processor.run(processor.parse(content));
    return toc?.map((item) => item._step);
  };

  expect(await steps(false)).toEqual([1, 2]);
  expect(await steps(true)).toEqual([1, 2]);
});

test('Rehype Toc: markers in neither IDs nor search records', async () => {
  const file = new VFile('## Changelog [!toc]\n\n## API Reference [toc]\n\n## Use `[!toc]`\n');
  let html: string[] = [];
  const processor = remark()
    .use(remarkHeading)
    .use(remarkStructure)
    .use(remarkRehype)
    .use(rehypeToc, { exportToc: { as: 'data' } })
    .use(() => (tree: Root) => {
      html = (tree as unknown as { children: { properties?: { id?: string } }[] }).children.flatMap(
        (node) => node.properties?.id ?? [],
      );
    });
  await processor.run(processor.parse(file), file);

  expect(html).toEqual(['changelog', 'use-toc']);
  expect(file.data.rehypeToc?.map((item) => item.url)).toEqual(['#api-reference', '#use-toc']);
  expect(file.data.structuredData?.headings).toEqual([
    { id: 'changelog', content: 'Changelog' },
    { id: 'api-reference', content: 'API Reference' },
    { id: 'use-toc', content: 'Use `[!toc]`' },
  ]);
});

test('Remark Steps: IDs without the order of plugins', async () => {
  const ids = async (plugins: PluggableList) => {
    const file = new VFile('### Install [step]\n\n### 2. Deploy\n');
    const processor = remark().use(plugins);
    await processor.run(processor.parse(file), file);
    return file.data.toc?.map((item) => item.url);
  };

  expect(await ids([remarkSteps, remarkHeading])).toEqual(['#install', '#deploy']);
  expect(await ids([remarkHeading, remarkSteps])).toEqual(['#install', '#deploy']);
});

test('parse meta strings', () => {
  expect(
    parseCodeBlockAttributes(
      `title="hello 'world'" tab='hello "world"' twoslash funny:invalid="" 'invalid'name="test"`,
    ),
  ).toMatchInlineSnapshot(`
    {
      "attributes": {
        "funny": null,
        "tab": "hello "world"",
        "title": "hello 'world'",
        "twoslash": null,
      },
      "rest": "   :invalid="" 'invalid'name="test"",
    }
  `);
});

test('Remark LLMs: filterElement', async () => {
  const result = await remark()
    .use(remarkMdx)
    .use(remarkLLMs, {
      _data: true,
      filterElement(node) {
        if (node.type !== 'mdxJsxFlowElement' && node.type !== 'mdxJsxTextElement') return true;
        return node.name !== 'Callout';
      },
    })
    .process('<Callout type="warn">dropped</Callout>\n\ntext after\n');

  expect(result.data.markdown).not.toContain('Callout');
  expect(result.data.markdown).not.toContain('dropped');
  expect(result.data.markdown).toContain('text after');
});

test('Remark LLMs: keep the authored source', async () => {
  const content = [
    "import { Callout } from './callout';",
    '',
    '# Heading',
    '',
    'Setext Heading',
    '==============',
    '',
    '## Custom [#custom-id]',
    '',
    '![Image](./image.png)',
    '',
    '<Unwrap>',
    '  Unwrapped **content**.',
    '',
    '  ```npm',
    '  npm i fumadocs-core',
    '  ```',
    '</Unwrap>',
    '',
    '- Item:',
    '',
    '  <Generated />',
    '',
    '> <Generated />',
    '',
    '<Callout title="Note">',
    '  With ![image](./nested.png).',
    '</Callout>',
  ].join('\n');

  const result = await remark()
    .use(remarkMdx)
    .use(() => (tree: Root, file: VFile) => {
      walk<Nodes>(tree, (node, index, parent) => {
        // generated nodes don't change the output
        if (node.type === 'image' && parent && index !== undefined)
          parent.children[index] = {
            type: 'mdxJsxTextElement',
            name: 'img',
            attributes: [],
            children: [],
          };
        if (node.type === 'mdxJsxFlowElement' && node.name === 'Generated')
          replaceSource(file, node, '**Generated**\n\nContent.');
      });
    })
    .use(remarkHeading)
    .use(remarkNpm)
    .use(remarkLLMs, {
      _data: true,
      filterElement: (node) =>
        node.type !== 'mdxJsxFlowElement' || node.name !== 'Unwrap' || 'children-only',
    })
    .process(content);

  expect(result.data.markdown).toMatchInlineSnapshot(`
    "# Heading [#heading]

    Setext Heading [#setext-heading]
    ==============

    ## Custom [#custom-id]

    ![Image](./image.png)

    Unwrapped **content**.

    \`\`\`npm
    npm i fumadocs-core
    \`\`\`

    - Item:

      **Generated**

      Content.

    > **Generated**
    >
    > Content.

    <Callout title="Note">
      With ![image](./nested.png).
    </Callout>
    "
  `);
});

test('Remark LLMs: ignore generated nodes', async () => {
  const stringify = async (plugin?: (tree: Root) => void) => {
    const result = await remark()
      .use(remarkMdx)
      .use(() => plugin)
      .use(remarkHeading)
      .use(remarkLLMs, { _data: true })
      .process('# Title\n\nFirst paragraph.\n\n## Section\n\nLast paragraph.\n');
    return result.data.markdown;
  };
  const generated = () => {
    const tree = remark().parse('## Generated\n\nGenerated text.');
    walk<Nodes>(tree, (node) => {
      delete node.position;
    });
    return tree.children;
  };
  const expected = await stringify();

  expect(expected).toContain('## Section [#section]');
  for (const plugin of [
    (tree: Root) => void tree.children.push(...generated()),
    (tree: Root) => void tree.children.unshift(...generated()),
    (tree: Root) => void tree.children.splice(2, 0, ...generated()),
  ])
    expect(await stringify(plugin)).toBe(expected);
});

test('Remark LLMs: nested replacements', async () => {
  const content = ['<Outer>', '  # Inner', '', '  <Item />', '</Outer>', '', '<Item />', ''].join(
    '\n',
  );
  const stringify = async (plugin: (tree: Root, file: VFile) => void) => {
    const result = await remark()
      .use(remarkMdx)
      .use(() => plugin)
      .use(remarkHeading)
      .use(remarkLLMs, { _data: true })
      .process(content);
    return result.data.markdown;
  };
  const find = (tree: Root, name: string) => {
    const out: MdxJsxFlowElement[] = [];
    walk<Nodes>(tree, (node) => {
      if (node.type === 'mdxJsxFlowElement' && node.name === name) out.push(node);
    });
    return out;
  };

  // a string covers the edits inside made before it, and blocks those made after
  const expected = 'Outer.\n\nItem.\n';
  expect(
    await stringify((tree, file) => {
      replaceSource(file, find(tree, 'Outer')[0], 'Outer.');
      for (const item of find(tree, 'Item')) replaceSource(file, item, 'Item.');
    }),
  ).toBe(expected);
  expect(
    await stringify((tree, file) => {
      for (const item of find(tree, 'Item')) replaceSource(file, item, 'Item.');
      replaceSource(file, find(tree, 'Outer')[0], 'Outer.');
    }),
  ).toBe(expected);
  // the last edit of a node wins
  expect(
    await stringify((tree, file) => {
      replaceSource(file, find(tree, 'Outer')[0], 'Outer.');
      for (const item of find(tree, 'Item')) replaceSource(file, item, 'Item.');
      replaceSource(file, find(tree, 'Item')[1], 'Last.');
    }),
  ).toBe('Outer.\n\nLast.\n');
  // children moved out of a replaced node are gone with it
  expect(
    await stringify((tree, file) => {
      const outer = find(tree, 'Outer')[0];
      replaceSource(file, outer, 'Outer.');
      tree.children.splice(tree.children.indexOf(outer), 1, ...outer.children);
    }),
  ).toBe('Outer.\n\n<Item />\n');

  // a function applies the edits inside, made before or after it
  const composed = ':::note\n# Inner [#inner]\n\nItem.\n:::\n\nItem.\n';
  const wrap = (file: VFile, outer: MdxJsxFlowElement) =>
    replaceSource(file, outer, (s) => `:::note\n${s.inner(outer)}\n:::`);
  expect(
    await stringify((tree, file) => {
      wrap(file, find(tree, 'Outer')[0]);
      for (const item of find(tree, 'Item')) replaceSource(file, item, 'Item.');
    }),
  ).toBe(composed);
  expect(
    await stringify((tree, file) => {
      for (const item of find(tree, 'Item')) replaceSource(file, item, 'Item.');
      wrap(file, find(tree, 'Outer')[0]);
    }),
  ).toBe(composed);
  // with the last edit of each node inside
  expect(
    await stringify((tree, file) => {
      const item = find(tree, 'Item')[0];
      replaceSource(file, item, 'Before.');
      wrap(file, find(tree, 'Outer')[0]);
      replaceSource(file, item, 'After.');
    }),
  ).toBe(':::note\n# Inner [#inner]\n\nAfter.\n:::\n\n<Item />\n');
  // and the edits made to its node before it
  expect(
    await stringify((tree, file) => {
      const outer = find(tree, 'Outer')[0];
      replaceSource(file, outer, 'Outer.');
      replaceSource(file, outer, (s) => `${s.stringify(outer)} Second.`);
      replaceSource(file, outer, (s) => `${s.stringify(outer)} Third.`);
    }),
  ).toBe('Outer. Second. Third.\n\n<Item />\n');
  // or picks the children it needs
  expect(
    await stringify((tree, file) => {
      const outer = find(tree, 'Outer')[0];
      replaceSource(file, outer, (s) => s.stringify(outer.children[0]));
    }),
  ).toBe('# Inner [#inner]\n\n<Item />\n');
});

test('Stringifier: edits of the syntax of a node are not its children', () => {
  const file = new VFile('See [the docs](/docs "Docs").\n');
  const tree = remark().parse(file);
  let link: Nodes | undefined;
  walk<Nodes>(tree, (node) => {
    if (node.type === 'link') link = node;
  });
  const s = createStringifier(file);
  const start = String(file.value).indexOf('/docs');
  s.edit(start, start + 5, '/next/docs');

  expect(s.inner(link!)).toBe('the docs');
  expect(s.stringify(tree)).toBe('See [the docs](/next/docs "Docs").\n');
});

test('Remark LLMs: replaced headings', async () => {
  const stringify = async (text: (heading: Heading) => Replacement) => {
    const result = await remark()
      .use(remarkMdx)
      .use(() => (tree: Root, file: VFile) => {
        walk<Nodes>(tree, (node) => {
          if (node.type === 'heading') replaceSource(file, node, text(node));
        });
      })
      .use(remarkHeading)
      .use(remarkLLMs, { _data: true })
      .process('## Heading\n\nText.\n');
    return result.data.markdown;
  };

  // its ID is part of the node, not of its children
  expect(await stringify((node) => (s) => `## ${s.inner(node).toUpperCase()}`)).toBe(
    '## HEADING\n\nText.\n',
  );
  expect(await stringify((node) => (s) => `${s.stringify(node)} (new)`)).toBe(
    '## Heading [#heading] (new)\n\nText.\n',
  );
});

test('Remark LLMs: replacements of embedded content', async () => {
  const result = await remark()
    .use(remarkMdx)
    .use(() => (tree: Root, file: VFile) => {
      const target = tree.children[1];
      const source = 'First <A />.\n\nSecond <B />.\n\n- <C />';
      const embedded = remark().use(remarkMdx).parse(source);
      const { children } = embedded;
      // before and after embedding
      walk<Nodes>(embedded, (node) => {
        if (node.type === 'mdxJsxTextElement' && node.name === 'A') replaceSource(file, node, 'a');
      });
      embedSource(file, target, source, children);
      Object.assign(target, { type: 'root', children });
      walk<Nodes>(tree, (node) => {
        if (node.type === 'mdxJsxTextElement' && node.name === 'B') replaceSource(file, node, 'b');
        if (node.type === 'mdxJsxFlowElement' && node.name === 'C')
          replaceSource(file, node, 'Multi\n\nline');
      });
    })
    .use(remarkLLMs, { _data: true })
    .process('Before.\n\n<Embed />\n\nAfter.\n');

  expect(result.data.markdown).toBe(
    'Before.\n\nFirst a.\n\nSecond b.\n\n- Multi\n\n  line\n\nAfter.\n',
  );
});

test('Remark LLMs: edits of plugins', async () => {
  const content = [
    '# Title',
    '',
    '<Note>',
    '  Inside <Replace />.',
    '</Note>',
    '',
    '- Item:',
    '',
    '  <Embed />',
    '',
    '<Swap />',
    '',
  ].join('\n');

  let embedded: RootContent[] = [];
  const result = await remark()
    .use(remarkMdx)
    .use(() => (tree: Root, file: VFile) => {
      walk<Nodes>(tree, (node, index, parent) => {
        if (node.type !== 'mdxJsxFlowElement' && node.type !== 'mdxJsxTextElement') return;
        if (node.name === 'Replace') replaceSource(file, node, '**replaced**');
        if (node.name === 'Embed') {
          const source = '## Embedded\n\nFrom *another* source.';
          embedded = remark().parse(source).children;
          embedSource(file, node, source, embedded);
          Object.assign(node, { type: 'root', children: embedded });
        }
        if (node.name === 'Swap' && parent && index !== undefined) {
          replaceSource(file, node, 'Swapped.');
          parent.children.splice(index, 1, { type: 'paragraph', children: [] });
        }
      });
      // ignored without a position
      replaceSource(file, { type: 'paragraph', children: [] }, 'broken');
    })
    .use(remarkHeading)
    .use(remarkLLMs, { _data: true })
    .process(content);

  expect(result.data.markdown).toMatchInlineSnapshot(`
    "# Title [#title]

    <Note>
      Inside **replaced**.
    </Note>

    - Item:

      ## Embedded [#embedded]

      From *another* source.

    Swapped.
    "
  `);
  // positions of embedded content are kept
  expect(embedded[0].position?.start).toEqual({ line: 1, column: 1, offset: 0 });
});

test('Remark Structure: components render in outputs that read the props', async () => {
  const { compile, run } = await import('@mdx-js/mdx');
  const runtime = await import('react/jsx-runtime');
  // the module instance that renders records
  const server = await import('fumadocs-core/server');
  const code = await compile(
    {
      value: `export function Local() {
  _server.asMarkdown();
  return 'Fumadocs';
}

export function Bold({ children }) {
  if (_server.asMarkdown()) return _server.md\`**\${children}**\`;
  return <b>{children}</b>;
}

export function Linked() {
  _server.asMarkdown();
  return <a href="/docs">the docs</a>;
}

Declared: <Local />, from MDX components: <ProductName />, as a value: {<Local />}.

Made with md: <Bold>text</Bold>.

From MDX components, as a value: {<ProductName />}.

<Card icon={<Icon />} title="Core" data={{ a: 1 }} />

See <Linked /> and [a guide](/guide).
`,
      data: { unstable_runtimeOutputs: true },
    },
    { outputFormat: 'function-body', remarkPlugins: [[remarkStructure, { exportAs: true }]] },
  );
  const { structuredData } = await run(`const _server = arguments[0]._server;\n${String(code)}`, {
    ...runtime,
    _server: server,
  } as never);
  const records = structuredData as StructuredRecords;
  function ProductName() {
    server.asMarkdown();
    return 'Fumadocs UI';
  }

  // MDX components are page props, the missing ones are kept as JSX syntax
  expect((await renderStructuredData(records, {})).contents[0].content).toBe(
    'Declared: Fumadocs, from MDX components: <ProductName />, as a value: Fumadocs.',
  );
  const data = await renderStructuredData(records, { components: { ProductName } });
  expect(data.contents.map((item) => item.content)).toEqual([
    'Declared: Fumadocs, from MDX components: Fumadocs UI, as a value: Fumadocs.',
    // Markdown forms render like in processed Markdown
    'Made with md: **text**.',
    // components in authored code resolve like in the content
    'From MDX components, as a value: Fumadocs UI.',
    // rendered for search: an HTML tag without the props that aren't text, the text of a rendered link like an authored one
    '<Card title="Core" />',
    'See the docs and a guide.',
  ]);
  // read without rendering, components are tags
  expect(readStructuredData(records, {}).contents.map((item) => item.content)).toEqual([
    'Declared: <Local />, from MDX components: <ProductName />, as a value: <Local />.',
    'Made with md: <Bold>text</Bold>.',
    'From MDX components, as a value: <ProductName />.',
    '<Card title="Core" />',
    'See <Linked /> and a guide.',
  ]);
});

test('Remark Show: branches and expressions render from code in every output', async () => {
  const { compile, run } = await import('@mdx-js/mdx');
  const runtime = await import('react/jsx-runtime');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const server = await import('@/server');
  const { renderToMarkdown } = server;
  const { remarkShow } = await import('@/mdx-plugins/remark-show');

  const source = `# Deploy on {props.framework}

<span data-framework={props.framework} />

A {props.framework === "next" && "x"} B {true}

<show when={props.edition === "pro"}>
## Pro
</show>

## Overview

Shared.

<show when={props.framework === "astro"}>
## Setup

Astro only.
</show>

After the branch.

<show when={props.framework === "waku"}>Waku detects the **platform**.</show>

<show when={props.framework === "astro" && props.pm === "pnpm"}>
## With pnpm
</show>

1. First.
2. <show when={props.framework === "waku"}>
     Waku, on two
     lines.
   </show>
   <show when={props.framework === "astro"}>
     Astro.
   </show>

<show when={props.framework === "waku"}>
## Setup
</show>

{/* by <author@example.com> */}

## Notes {/* draft <Badge> */}

## Mode <show when={props.framework === "waku"}>Waku</show>`;

  // set by the content source, like the collection of Fumadocs MDX
  const code = await compile(
    { value: source, data: { unstable_runtimeOutputs: true } },
    {
      outputFormat: 'function-body',
      baseUrl: import.meta.url,
      remarkPlugins: [remarkShow, remarkHeading, [remarkStructure, { exportAs: true }], remarkLLMs],
      rehypePlugins: [rehypeToc, rehypeHeading],
    },
  );
  // the generated imports of `fumadocs-core/server`, from the source
  const body = String(code).replace(
    /await import\([^)]*"fumadocs-core\/server"\)\)?/g,
    'arguments[0]._server',
  );
  const mod = await run(body, { ...runtime, _server: server } as never);
  type Page = {
    toc: (props: object) => { url: string }[];
    structuredData: StructuredRecords;
    _markdown: (props: object) => unknown;
  };
  const page = mod as unknown as Page;
  const outputs = async (props: Record<string, unknown>) => ({
    toc: page.toc(props).map((item) => item.url),
    structured: await renderStructuredData(page.structuredData, props),
    markdown: await renderToMarkdown(runtime.jsx(page._markdown as never, props)),
    html: renderToStaticMarkup(runtime.jsx(mod.default, props)),
  });

  const astro = await outputs({ framework: 'astro' });
  const waku = await outputs({ framework: 'waku' });
  const pnpm = await outputs({ framework: 'astro', pm: 'pnpm' });

  // every output keeps only the branches that show, IDs read the props
  // a comment is no text, a branch in a heading counts when it shows
  expect(astro.toc).toEqual(['#deploy-on-astro', '#overview', '#setup', '#notes', '#mode']);
  // a heading in two branches has the same ID in both
  expect(waku.toc).toEqual(['#deploy-on-waku', '#overview', '#setup', '#notes', '#mode-waku']);
  expect(pnpm.toc).toContain('#with-pnpm');
  expect(astro.structured.headings.map((item) => item.content)).toEqual([
    'Deploy on astro',
    'Overview',
    'Setup',
    'Notes',
    'Mode',
  ]);
  expect(waku.html).toContain('<h2 id="mode-waku">Mode Waku</h2>');
  expect(waku.structured.contents.map((item) => item.content)).toContain(
    'Waku detects the **platform**.',
  );
  expect(astro.structured.contents.map((item) => item.content)).not.toContain(
    'Waku detects the **platform**.',
  );
  // content after a branch belongs to the last heading that shows with it
  const after = (data: StructuredData) =>
    data.contents.find((item) => item.content === 'After the branch.')?.heading;
  expect(after(astro.structured)).toBe('setup');
  expect(after(waku.structured)).toBe('overview');
  // expressions are values
  expect(waku.markdown).toContain('# Deploy on waku [#deploy-on-waku]');
  expect(waku.html).toContain('<h1 id="deploy-on-waku">Deploy on waku</h1>');
  expect(waku.markdown).not.toContain('Pro');
  expect(waku.markdown).toContain('Waku detects the **platform**.');
  expect(astro.markdown).toContain('Astro only.');
  expect(waku.markdown).not.toContain('Astro only.');
  expect(waku.markdown).not.toMatch(/\n{3,}/);
  // an expression of comments renders nothing
  expect(waku.markdown).not.toContain('author@example.com');
  // a branch in a list item keeps its prefixes, the whitespace after a branch goes with it
  expect(waku.markdown).toContain('2. Waku, on two\n   lines.');
  expect(astro.markdown).toContain('2. Astro.');

  expect(waku.html).toContain('data-framework="waku"');
  // booleans render nothing
  expect(waku.html).toContain('<p>A  B </p>');
  expect(astro.html).not.toContain('With pnpm');
  expect(pnpm.html).toContain('With pnpm');
});

test('Runtime outputs: the components of authored code are MDX components', async () => {
  const { compile, run } = await import('@mdx-js/mdx');
  const runtime = await import('react/jsx-runtime');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const server = await import('@/server');
  const code = await compile(
    {
      value: `## Use {<Badge>new</Badge>} <Badge style={{ color: "red" }}>beta</Badge> {{ a: "v" }.a}

Text {<kit.Tag>x</kit.Tag>} <Kept icon={<Icon />} {...{ extra: <Extra /> }} />
`,
      data: { unstable_runtimeOutputs: true },
    },
    {
      outputFormat: 'function-body',
      baseUrl: import.meta.url,
      remarkPlugins: [remarkHeading, [remarkStructure, { exportAs: true }], remarkLLMs],
      rehypePlugins: [rehypeToc, rehypeHeading],
    },
  );
  const body = String(code).replace(
    /await import\([^)]*"fumadocs-core\/server"\)\)?/g,
    'arguments[0]._server',
  );
  const mod = await run(body, { ...runtime, _server: server } as never);
  const page = mod as unknown as {
    toc: (props: object) => { url: string; title: ReactNode }[];
    structuredData: StructuredRecords;
    _markdown: (props: object) => unknown;
  };
  const tag = (props: { children?: ReactNode }) => runtime.jsx('b', { children: props.children });
  const props = {
    components: { Badge: tag, kit: { Tag: tag }, Kept: tag, Icon: tag, Extra: tag },
  };

  expect(renderToStaticMarkup(runtime.jsx(mod.default, props))).toBe(
    '<h2 id="use--beta-v">Use <b>new</b> <b>beta</b> v</h2>\n<p>Text <b>x</b> <b></b></p>',
  );
  const titles = (props: object) =>
    page.toc(props).map((item) => [item.url, renderToStaticMarkup(item.title)]);
  expect(titles(props)).toEqual([['#use--beta-v', 'Use <b>new</b> <b>beta</b> v']]);
  // without the MDX components, a component of a title is its content
  expect(titles({})).toEqual([['#use--beta-v', 'Use new beta v']]);
  // a member tag reads its component from its object, in the MDX components or not
  for (const components of [props.components, undefined]) {
    expect(await renderStructuredData(page.structuredData, { components })).toEqual({
      headings: [{ id: 'use--beta-v', content: 'Use <Badge>new</Badge> <Badge>beta</Badge> v' }],
      contents: [{ heading: 'use--beta-v', content: 'Text <kit.Tag>x</kit.Tag> <Kept />' }],
    });
  }
  expect(readStructuredData(page.structuredData, {}).contents[0].content).toBe(
    'Text <kit.Tag>x</kit.Tag> <Kept />',
  );
  await expect(server.renderToMarkdown(runtime.jsx(page._markdown as never, props))).resolves.toBe(
    '## Use <Badge>new</Badge> <Badge>beta</Badge> v [#use--beta-v]\n\nText <kit.Tag>x</kit.Tag> <Kept />',
  );
});

test('Remark Heading: headings with IDs from code stay headings for other plugins', async () => {
  const { compile, run } = await import('@mdx-js/mdx');
  const runtime = await import('react/jsx-runtime');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const code = await compile(
    {
      value:
        '### Install [step]\n\nA\n\n### Use {props.name} <Badge>new</Badge> [step]\n\nB\n\n### Deploy [step]\n',
      data: { unstable_runtimeOutputs: true },
    },
    {
      outputFormat: 'function-body',
      baseUrl: import.meta.url,
      remarkPlugins: [remarkHeading, remarkSteps],
      rehypePlugins: [rehypeToc, rehypeHeading],
    },
  );
  const mod = await run(String(code), runtime as never);
  const toc = mod.toc as (props: object) => { url: string; _step?: number; title: never }[];
  const components = {
    Badge: (props: { children: string }) => runtime.jsx('b', props),
    // headings are MDX components like before
    h3: (props: object) => runtime.jsx('h4', props),
  };

  expect(renderToStaticMarkup(runtime.jsx(mod.default, { name: 'X', components }))).toBe(
    '<div class="fd-steps"><div class="fd-step"><h4 data-fd-step="1" id="install">Install</h4><p>A</p></div><div class="fd-step"><h4 data-fd-step="2" id="use-x-new">Use X <b>new</b></h4><p>B</p></div><div class="fd-step"><h4 data-fd-step="3" id="deploy">Deploy</h4></div></div>',
  );
  const titles = (props: object) =>
    toc(props).map((item) => [item.url, item._step, renderToStaticMarkup(item.title)]);
  expect(titles({ name: 'X', components })).toEqual([
    ['#install', 1, 'Install'],
    ['#use-x-new', 2, 'Use X <b>new</b>'],
    ['#deploy', 3, 'Deploy'],
  ]);
  // without the MDX components, a component of a title is its content
  expect(titles({ name: 'X' })[1][2]).toBe('Use X new');
});

test('Remark Heading: a custom slug slugs when rendering with its own runtime', async () => {
  const { compile } = await import('@mdx-js/mdx');
  const { createHeadingIds } = await import('@/mdx-plugins/remark-heading.runtime');
  const slug = (_root: unknown, _heading: unknown, text: string) => text.toUpperCase();
  const run = async (options: object) =>
    String(
      await compile(
        { value: '## On {props.framework}\n', data: { unstable_runtimeOutputs: true } },
        { remarkPlugins: [[remarkHeading, options]], rehypePlugins: [rehypeHeading] },
      ),
    );

  // slugged from the source
  const fromSource = await run({ slug });
  expect(fromSource).toContain('id: "ON PROPS.FRAMEWORK"');
  expect(fromSource).not.toContain('_headingIds');

  // its module replaces the runtime of Fumadocs
  const fromCode = await run({ slug, slugImportSource: '@/lib/heading' });
  expect(fromCode).toContain(
    'import {createHeadingIds as _createHeadingIds} from "@/lib/heading";',
  );
  expect(fromCode).toContain('id: _headingIds(props)[0]');

  // which the module can call with its own slugger, created for each page
  const list = (_props: object, slug: (parts: unknown[]) => string) => [
    slug(['On ', 'next']),
    '',
    slug(['On next']),
  ];
  const ids = createHeadingIds(list, () => {
    const seen = new Set<string>();
    return (text) => {
      const id = text.toUpperCase();
      if (seen.has(id)) return `${id}-AGAIN`;
      seen.add(id);
      return id;
    };
  });
  expect(ids({})).toEqual(['ON NEXT', '', 'ON NEXT-AGAIN']);
});

test('Remark Show: steps and tabs go on through branches', async () => {
  const { compile, run } = await import('@mdx-js/mdx');
  const runtime = await import('react/jsx-runtime');
  const { jsx } = runtime;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const server = await import('@/server');
  const { remarkShow } = await import('@/mdx-plugins/remark-show');
  const { remarkCodeTab } = await import('@/mdx-plugins/remark-code-tab');

  const source = `### Install [step]

#### Download [step]

#### Unpack [step]

<show when={props.framework === "waku"}>

### Create the Source [step] [!toc]

</show>

<show when={props.framework === "astro"}>

### Add the Collection [step]

</show>

### Done [step]

\`\`\`ts tab="source.config.ts"
shared
\`\`\`

<show when={props.framework === "waku"}>

\`\`\`ts tab="waku.config.ts"
waku
\`\`\`

</show>

## Deploy

<show when={props.framework === "astro"}>

\`\`\`ts tab="astro.config.ts"
astro
\`\`\`

</show>

\`\`\`ts tab="lib/source.ts"
source
\`\`\`

<show when={props.framework === "waku"}>

### Build [step]

## Check

### Run [step]

\`\`\`ts tab="a.ts"
a
\`\`\`

\`\`\`ts tab="b.ts"
b
\`\`\`

</show>
`;
  const code = await compile(
    { value: source, data: { unstable_runtimeOutputs: true } },
    {
      outputFormat: 'function-body',
      baseUrl: import.meta.url,
      remarkPlugins: [
        remarkShow,
        remarkSteps,
        remarkCodeTab,
        remarkHeading,
        [remarkStructure, { exportAs: true }],
        remarkLLMs,
      ],
      rehypePlugins: [rehypeToc, rehypeHeading],
    },
  );
  const body = String(code).replace(
    /await import\([^)]*"fumadocs-core\/server"\)\)?/g,
    'arguments[0]._server',
  );
  const mod = await run(body, { ...runtime, _server: server } as never);
  const page = mod as unknown as {
    toc: (props: object) => { _step?: number }[];
    structuredData: StructuredRecords;
    _markdown: (props: object) => unknown;
  };
  const components = {
    CodeBlockTabs: (props: { defaultValue: string; children: ReactNode }) =>
      jsx('section', { 'data-default': props.defaultValue, children: props.children }),
    CodeBlockTabsList: (props: { children: ReactNode }) => jsx('nav', props),
    CodeBlockTabsTrigger: (props: { children: ReactNode }) =>
      jsx('b', { children: props.children }),
    CodeBlockTab: (props: { children: ReactNode }) => props.children,
  };
  const outputs = async (props: Record<string, unknown>) => ({
    steps: page.toc(props).map((item) => item._step),
    headings: (await renderStructuredData(page.structuredData, props)).headings.map(
      (item) => item.content,
    ),
    markdown: await server.renderToMarkdown(jsx(page._markdown as never, props)),
    html: renderToStaticMarkup(jsx(mod.default, props)),
  });

  const waku = await outputs({ framework: 'waku', components });
  const astro = await outputs({ framework: 'astro', components });
  const next = await outputs({ framework: 'next', components });

  // a step in a branch is a step of the list around it, numbered among the steps that show
  // a step that isn't in the TOC counts
  expect(waku.steps).toEqual([1, 1, 2, 3, undefined, 1, undefined, 1]);
  // a list in a step has its own numbers
  expect(astro.steps).toEqual([1, 1, 2, 2, 3, undefined]);
  expect(next.steps).toEqual([1, 1, 2, 2, undefined]);
  expect(next.html.match(/class="fd-steps"/g)).toHaveLength(2);
  expect(next.html.match(/class="fd-step"/g)).toHaveLength(4);
  expect(astro.html.match(/class="fd-step"/g)).toHaveLength(5);
  // a heading of another kind ends the list in its branch: the branch has lists of its own
  expect(waku.html.match(/class="fd-steps"/g)).toHaveLength(4);
  expect(waku.html).toContain('</div><h2 id="check">Check</h2><div class="fd-steps">');

  // a tab in a branch is a tab of the code blocks around it
  const tabs = (html: string) => {
    const out: string[] = [];
    for (const [, value, list] of html.matchAll(
      /<section data-default="([^"]+)"><nav>(.+?)<\/nav>/g,
    ))
      out.push(`${value}: ${list.replaceAll('</b><b>', ', ').replace(/<\/?b>/g, '')}`);
    return out;
  };
  expect(tabs(waku.html)).toEqual([
    'source.config.ts: source.config.ts, waku.config.ts',
    'lib/source.ts: lib/source.ts',
    // the tabs of a branch alone
    'a.ts: a.ts, b.ts',
  ]);
  // the first tab that shows is the default one
  expect(tabs(astro.html)).toEqual([
    'source.config.ts: source.config.ts',
    'astro.config.ts: astro.config.ts, lib/source.ts',
  ]);
  expect(tabs(next.html)).toEqual([
    'source.config.ts: source.config.ts',
    'lib/source.ts: lib/source.ts',
  ]);

  // the other outputs read the same branches
  expect(waku.markdown).toContain('### Create the Source [step]');
  expect(waku.markdown).toContain('```ts tab="waku.config.ts"');
  expect(astro.markdown).not.toContain('waku');
  expect(astro.markdown).not.toContain('<show');
  expect(astro.headings).toEqual([
    'Install',
    'Download',
    'Unpack',
    'Add the Collection',
    'Done',
    'Deploy',
  ]);
});

test('Remark Show: static outputs analyse the source', async () => {
  const { compile } = await import('@mdx-js/mdx');
  const { remarkShow } = await import('@/mdx-plugins/remark-show');
  const compileStatic = (value: string, remarkPlugins: PluggableList = []) =>
    compile(value, {
      remarkPlugins: [remarkShow, remarkHeading, ...remarkPlugins],
      rehypePlugins: [rehypeToc],
    });
  const file = String(
    await compileStatic('## Deploy on {props.framework}\n\nAstro.\n', [
      [remarkStructure, { exportAs: true }],
      remarkLLMs,
    ]),
  );
  expect(file).toContain(
    'export const _markdown = "## Deploy on {props.framework} [#deploy-on-propsframework]\\n\\nAstro.\\n";',
  );
  expect(file).toContain('"content": "Deploy on {props.framework}"');
  expect(file).toMatch(
    /export const toc = \[\{\n\s+depth: 2,\n\s+url: "#deploy-on-propsframework"/,
  );
  // IDs are slugged from the source, like the TOC
  expect(file).toContain('id: "deploy-on-propsframework"');
  expect(file).not.toContain('_headingIds');

  // a string of Markdown is static in a source that renders pages for props too, with the ID slugged from the source
  const mixed = String(
    await compile(
      { value: '## Deploy on {props.framework}\n', data: { unstable_runtimeOutputs: true } },
      { remarkPlugins: [remarkHeading, [remarkLLMs, { output: 'string' }]] },
    ),
  );
  expect(mixed).toContain(
    'export const _markdown = "## Deploy on {props.framework} [#deploy-on-propsframework]\\n";',
  );

  // the source decides whether outputs read the props, a static output fails on branches that only props tell apart
  const branch = '<show when={props.a}>\n## Astro\n\n[Astro](/astro).\n</show>\n';
  for (const plugins of [
    [],
    [[remarkStructure, { exportAs: true }]],
    [remarkLLMs],
    [[remarkLLMs, { output: 'string' }]],
  ])
    await expect(compileStatic(branch, plugins as PluggableList)).rejects.toThrow(
      'the outputs of this document are static',
    );
});

test('Remark TS to JS', async () => {
  const content = await fs.readFile(path.resolve(cwd, './fixtures/ts2js.md'));
  const result = await createProcessor({
    remarkPlugins: [remarkTypeScriptToJavaScript],
    jsx: true,
  }).process(content);

  await expect(String(result.value)).toMatchFileSnapshot(
    path.resolve(cwd, './fixtures/ts2js.output.jsx'),
  );
});

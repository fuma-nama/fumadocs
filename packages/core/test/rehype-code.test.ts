import { describe, expect, test } from 'vitest';
import { remark } from 'remark';
import remarkRehype from 'remark-rehype';
import type { Element, Nodes, Root } from 'hast';
import type { ShikiTransformer } from '@shikijs/types';
import type { Language } from '@pierre/highlights/core';
import tsLang from '@pierre/highlights/langs/typescript';
import { rehypeCode, rehypeCodeDefaultOptions, type RehypeCodeOptions } from '@/mdx-plugins';
import { walk } from '@/mdx-plugins/utils';
import { rehypeCodeFromHighlighter } from '@/mdx-plugins/rehype-code.core';
import { createHighlights } from '@/highlight/highlights';
import { createShikiHighlighter } from '@/highlight/shiki';
import { createHighlighter } from 'shiki';

async function process(source: string): Promise<Root> {
  const processor = remark().use(remarkRehype).use(rehypeCode, { inline: 'tailing-curly-colon' });

  return (await processor.run(processor.parse(source))) as Root;
}

/**
 * Tokens are `<span style="--shiki-light:...">` elements, raw text
 * isn't. Counting them tells us whether the node was highlighted.
 */
function countTokens(tree: Root, tagName: 'pre' | 'code'): number {
  let count = 0;

  walk<Nodes>(tree, (node) => {
    if (node.type !== 'element' || node.tagName !== tagName) return;
    const classes = node.properties?.class ?? node.properties?.className;
    if (!String(classes ?? '').includes('shiki')) return;

    walk<Nodes>(node, (child) => {
      if (child.type !== 'element') return;
      if (child.tagName === 'span' && typeof child.properties?.style === 'string') count++;
    });
  });

  return count;
}

describe('Rehype Code', () => {
  test('highlights a top-level code block', async () => {
    const tree = await process(['```ts', 'console.log("hello");', '```'].join('\n'));

    expect(countTokens(tree, 'pre')).toBeGreaterThan(0);
  });

  // the visitor used to `return 'skip'` on every unmatched element, which
  // aborted traversal of the entire subtree of the first wrapper element.
  test.each([
    ['list item', ['1. item', '', '   ```ts', '   console.log("hello");', '   ```'].join('\n')],
    ['blockquote', ['> ```ts', '> console.log("hello");', '> ```'].join('\n')],
  ])('highlights a code block nested inside a %s', async (_name, source) => {
    const tree = await process(source);

    expect(countTokens(tree, 'pre')).toBeGreaterThan(0);
  });

  test('highlights inline code nested inside a list item', async () => {
    const tree = await process('1. item `console.log("hello"){:ts}`');

    expect(countTokens(tree, 'code')).toBeGreaterThan(0);
  });
});

function findPre(tree: Root): Element | undefined {
  let pre: Element | undefined;
  walk<Nodes>(tree, (node) => {
    if (node.type === 'element' && node.tagName === 'pre') pre ??= node;
  });
  return pre;
}

describe('Rehype Code (custom highlighter)', () => {
  const source = [
    '```ts title="a.ts"',
    'console.log("hello"); // [!code highlight]',
    '```',
    '',
    '`console.log(1){:ts}`',
    '',
    '```unknown',
    'plain',
    '```',
  ].join('\n');

  test('a function is created with the transformers and icons of Fumadocs', async () => {
    const processor = remark()
      .use(remarkRehype)
      .use(rehypeCodeFromHighlighter, ({ transformers }) => createHighlights({ transformers }), {
        inline: 'tailing-curly-colon',
      });
    const tree = await processor.run(processor.parse(source));

    expect(countTokens(tree, 'pre')).toBeGreaterThan(0);
    expect(countTokens(tree, 'code')).toBeGreaterThan(0);
    expect(JSON.stringify(tree)).toContain('"highlighted"');
    expect(findPre(tree)?.properties).toMatchObject({ title: 'a.ts', icon: expect.any(String) });
  });

  test('a notation on its own line marks the next line, like with Shiki', async () => {
    const processor = remark()
      .use(remarkRehype)
      .use(rehypeCodeFromHighlighter, ({ transformers }) => createHighlights({ transformers }));
    const tree = await processor.run(
      processor.parse(
        ['```js', 'const a = {', '  // [!code ++]', '  b: 1,', '};', '```'].join('\n'),
      ),
    );
    const text = (node: Nodes): string =>
      node.type === 'text'
        ? node.value
        : 'children' in node
          ? node.children.map(text).join('')
          : '';
    const lines: string[] = [];
    walk<Nodes>(tree, (node) => {
      if (node.type !== 'element' || node.properties.class?.toString().split(/[ ,]/)[0] !== 'line')
        return;
      lines.push(`${node.properties.class}: ${text(node)}`);
      return 'skip';
    });

    expect(lines).toEqual(['line: const a = {', 'line,diff,add:   b: 1,', 'line: };']);
  });

  test('a highlighter is used as it is', async () => {
    const processor = remark().use(remarkRehype).use(rehypeCodeFromHighlighter, createHighlights());
    const tree = await processor.run(processor.parse(source));

    expect(countTokens(tree, 'pre')).toBeGreaterThan(0);
    expect(JSON.stringify(tree)).not.toContain('"highlighted"');
    expect(findPre(tree)?.properties).toMatchObject({ title: 'a.ts' });
    expect(findPre(tree)?.properties.icon).toBeUndefined();
  });

  test('`_fd_prepare` hooks run before highlighting', async () => {
    const loaded: string[][] = [];
    const errors: unknown[] = [];
    const processor = remark()
      .use(remarkRehype)
      .use(
        rehypeCodeFromHighlighter,
        ({ transformers }) => {
          const highlighter = createHighlights({ transformers });
          return {
            ...highlighter,
            loadLanguage(...langs: string[]) {
              loaded.push(langs);
              return highlighter.loadLanguage(...langs);
            },
          };
        },
        {
          transformers: [
            {
              async _fd_prepare(_code, options) {
                if (options.meta) options.meta._prepared = true;
                return ['php'];
              },
              pre(pre) {
                pre.properties.prepared = this.options.meta?._prepared;
              },
            },
          ],
          parseMetaString(meta) {
            if (meta === 'throw') throw new Error('invalid meta');
            return {};
          },
          onError: (error) => errors.push(error),
        },
      );
    const tree = await processor.run(processor.parse('```ts\na\n```\n\n```ts throw\nb\n```'));

    expect(loaded).toEqual([['ts', 'php']]);
    expect(errors).toEqual([new Error('invalid meta')]);
    const prepared: unknown[] = [];
    walk<Nodes>(tree, (node) => {
      if (node.type === 'element' && node.tagName === 'pre')
        prepared.push(node.properties.prepared);
    });
    // the code block with an error isn't highlighted
    expect(prepared).toEqual([true, undefined]);
  });
});

describe('Rehype Code (MDX)', () => {
  const source = [
    '```ts title="a.ts"',
    'const a = "<b>&amp;</b>" + \'x\' && 1 < 2; // [!code highlight]',
    'let b = `${a}`;',
    '```',
  ].join('\n');

  async function render(options: Partial<RehypeCodeOptions>) {
    const { compile, run } = await import('@mdx-js/mdx');
    const runtime = await import('react/jsx-runtime');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const code = String(
      await compile(source, {
        outputFormat: 'function-body',
        rehypePlugins: [[rehypeCode, options]],
      }),
    );
    const { default: Content } = await run(code, { ...runtime, baseUrl: import.meta.url });
    return { code, html: renderToStaticMarkup(Content({})) };
  }

  test('a code block as HTML renders like one as JSX', async () => {
    const jsx = await render({});
    const html = await render({ tokens: 'html' });

    expect(jsx.code).not.toContain('dangerouslySetInnerHTML');
    expect(html.code.split('dangerouslySetInnerHTML')).toHaveLength(2);
    expect(html.code.length).toBeLessThan(jsx.code.length);
    expect(html.html).toContain('class="line highlighted"');
    expect(html.html).toBe(jsx.html);
  });

  test('a code block with other elements stays JSX', async () => {
    const transformers: ShikiTransformer[] = [
      {
        line(node, line) {
          if (line !== 2) return;
          node.children.push({
            type: 'element',
            tagName: 'a',
            properties: { href: '/b' },
            children: [{ type: 'text', value: 'b' }],
          });
        },
      },
    ];
    const jsx = await render({ transformers });
    const html = await render({ tokens: 'html', transformers });

    expect(html.code).toBe(jsx.code);
    expect(html.html).toContain('<a href="/b">b</a>');
  });

  test('a code block as HTML keeps the class of its language', async () => {
    const jsx = await render({ addLanguageClass: true });
    const html = await render({ tokens: 'html', addLanguageClass: true });

    expect(html.html).toContain('<code class="language-ts">');
    expect(html.html).toBe(jsx.html);
  });

  test('Shiki options of themes and languages', async () => {
    async function html(source: string, options: Partial<RehypeCodeOptions>) {
      const processor = remark().use(remarkRehype).use(rehypeCode, options);
      return JSON.stringify(await processor.run(processor.parse(source)));
    }
    const ts = ['```ts', 'const a = 1;', '```'].join('\n');

    expect(await html(ts, { theme: 'github-dark' })).toContain('color:#f97583');
    expect(await html(ts, { themes: { light: 'github-light', dark: 'github-dark' } })).toContain(
      '--shiki-dark:#f97583',
    );
    expect(
      await html(['```my-ts', 'const a = 1;', '```'].join('\n'), { langAlias: { 'my-ts': 'ts' } }),
    ).toContain('--shiki-dark:#f97583');

    const unknown = ['```unknown', 'const a = 1;', '```'].join('\n');
    await expect(html(unknown, {})).rejects.toThrow('Unknown language "unknown"');
    expect(await html(unknown, { fallbackLanguage: 'text' })).not.toContain('#f97583');
    await expect(html(ts, { theme: 'not-a-theme' })).rejects.toThrow('no theme named');
  });

  test('forwards Highlights options and recognizes custom langs in resolveLanguage', async () => {
    expect(rehypeCodeDefaultOptions.themes).toEqual({
      light: 'github-light',
      dark: 'github-dark',
    });
    expect(rehypeCodeDefaultOptions.defaultColor).toBe(false);

    const customLang: Language = {
      name: 'custom-dsl',
      aliases: { 'custom-dsl': 174 },
      wasm: tsLang.wasm,
    };
    const processor = remark()
      .use(remarkRehype)
      .use(rehypeCode, {
        themes: { light: 'github-light', dark: 'catppuccin-mocha' },
        cssVariablePrefix: '--rc-',
        defaultColor: 'light',
        tokenizeMaxLineLength: 20,
        langs: [customLang],
        langAlias: { dsl: 'custom-dsl' },
      });

    const dslTree = await processor.run(processor.parse('```dsl\nconst a = 1;\n```'));
    const dslJson = JSON.stringify(dslTree);
    expect(dslJson).toContain('color:#d73a49');
    expect(dslJson).toContain('--rc-dark:#cba6f7');

    const longTree = await processor.run(
      processor.parse('```custom-dsl\nconst veryLongVariable = 1;\n```'),
    );
    expect(JSON.stringify(longTree)).not.toContain('#d73a49');

    await expect(
      processor.run(processor.parse('```missing-lang\nconst a = 1;\n```')),
    ).rejects.toThrow('Unknown language "missing-lang"');
  });

  test('Shiki as the highlighter, with TextMate grammars and themes', async () => {
    const theme = {
      name: 'my-theme',
      type: 'dark' as const,
      colors: { 'editor.foreground': '#ffffff', 'editor.background': '#000000' },
      tokenColors: [{ scope: 'keyword.my', settings: { foreground: '#ff0000' } }],
    };
    const shiki = createShikiHighlighter(
      () =>
        createHighlighter({
          themes: [],
          langs: [
            {
              name: 'my-lang',
              scopeName: 'source.my',
              patterns: [{ match: '\\bfoo\\b', name: 'keyword.my' }],
              repository: {},
            },
          ],
        }),
      { themes: { light: 'github-light', dark: theme }, defaultColor: false },
    );
    const processor = remark()
      .use(remarkRehype)
      .use(rehypeCodeFromHighlighter, ({ transformers }) => shiki.override({ transformers }));
    const html = async (source: string) =>
      JSON.stringify(await processor.run(processor.parse(source)));

    expect(await html('```my-lang\nfoo bar\n```')).toContain('--shiki-dark:#FF0000');
    const ts = await html('```ts\nconst a = 1; // [!code ++]\n```');
    expect(ts).toContain('--shiki-light:#D73A49');
    expect(ts).toContain('"diff","add"');
    expect(await html('```unknown\nfoo\n```')).not.toContain('#FF0000');

    let created = 0;
    const base = createShikiHighlighter(
      () => {
        created++;
        return createHighlighter({ themes: [], langs: [] });
      },
      { theme: 'github-dark' },
    );
    await Promise.all([base.override({}).loadLanguage('ts'), base.override({}).loadLanguage('js')]);
    expect(created).toBe(1);
  });
});

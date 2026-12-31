import { describe, expect, test } from 'vitest';
import type { MdastPluginInput } from 'satteri';
import { compileMdx, type ExtraPluginHooks } from '@/compile';
import { applySatteriPreset } from '@/preset';
import { remarkLlms } from '@/remark-llms';
import { createElement } from 'react';
import * as JsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';

const source = '# Heading\n\nSome text.\n';
const AsyncFunction: new (...args: string[]) => (...args: unknown[]) => Promise<unknown> =
  Object.getPrototypeOf(async function () {}).constructor;

async function compile(
  environment: 'bundler' | 'runtime',
  extra?: Parameters<typeof compileMdx>[0]['options'],
) {
  const options = await applySatteriPreset({
    valueToExport: ['structuredData'],
    mdastPlugins: [remarkLlms({ as: 'markdown' })],
    ...extra,
  })(environment);

  return compileMdx({
    source,
    filePath: '/tmp/doc.mdx',
    // values that JSON can't hold stay as they are
    frontmatter: { title: 'Doc', date: new Date(0) },
    environment,
    options,
  });
}

describe('output-format aware exports', () => {
  test('program output carries the values as ESM exports', async () => {
    const { code } = await compile('bundler');

    expect(code).toContain('export const frontmatter =');
    expect(code).toContain('export const structuredData =');
    expect(code).toContain('export const markdown =');
  });

  test('function-body output carries the same values on the returned object', async () => {
    const { code, data } = await compile('runtime');

    // an `export`/`import` after the trailing `return` is a syntax error
    expect(code).not.toMatch(/^\s*export /m);
    expect(code).not.toMatch(/^\s*import /m);

    const fn = new AsyncFunction('opts', code);
    const out = (await fn({ ...JsxRuntime })) as {
      default: unknown;
      frontmatter: unknown;
      structuredData: { headings: unknown[] };
      markdown: string;
      toc: unknown[];
    };
    expect(out.default).toBeTypeOf('function');

    // `fd-exports` injects these into the tree, so the compiler returns them
    expect(out.frontmatter).toEqual({ title: 'Doc', date: new Date(0) });
    expect(out.structuredData.headings).toHaveLength(1);
    expect(out.markdown).toContain('Heading');
    expect(out.toc).toHaveLength(1);

    // and they remain readable from `data`
    expect(data.structuredData?.headings).toHaveLength(1);
  });

  test('a document with no headings exports an empty toc in both formats', async () => {
    const source = 'Just a paragraph.\n';

    const program = await compileMdx({
      source,
      filePath: '/tmp/plain.md',
      environment: 'bundler',
      options: await applySatteriPreset({})('bundler'),
    });
    expect(program.code).toContain('export const toc = []');

    const runtime = await compileMdx({
      source,
      filePath: '/tmp/plain.md',
      environment: 'runtime',
      options: await applySatteriPreset({})('runtime'),
    });
    const fn = new AsyncFunction('opts', runtime.code);
    const out = (await fn({ ...JsxRuntime })) as { toc?: unknown[] };
    expect(out.toc).toEqual([]);
  });

  test('collectExports hooks contribute, a later export of the same name wins', async () => {
    const declare = (name: string, value: string): MdastPluginInput & ExtraPluginHooks => ({
      name,
      before() {},
      collectExports: ({ addExport }) => addExport('dup', value),
    });

    for (const format of ['md', 'mdx'] as const) {
      const { code } = await compileMdx({
        source,
        filePath: `/tmp/doc.${format}`,
        environment: 'bundler',
        options: {
          mdastPlugins: [declare('first', '"first"'), declare('second', '"second"')],
        },
      });

      expect(code).toContain('export const dup = "second"');
      expect(code).not.toContain('"first"');
      // declared once, as a single ESM node
      expect(code.match(/const dup =/g)).toHaveLength(1);
    }
  });

  test('an empty document still compiles and exports', async () => {
    const { code } = await compileMdx({
      source: '',
      filePath: '/tmp/empty.md',
      frontmatter: { title: 'Empty' },
      environment: 'runtime',
      options: await applySatteriPreset({})('runtime'),
    });

    const fn = new AsyncFunction('opts', code);
    const out = (await fn({ ...JsxRuntime })) as { toc?: unknown[]; frontmatter?: unknown };
    expect(out.toc).toEqual([]);
    expect(out.frontmatter).toEqual({ title: 'Empty' });
  });
});

describe('text directives', () => {
  async function render(source: string, options?: Parameters<typeof applySatteriPreset>[0]) {
    const { code } = await compileMdx({
      source,
      filePath: '/tmp/doc.md',
      environment: 'runtime',
      options: await applySatteriPreset(options)('runtime'),
    });
    const fn = new AsyncFunction('opts', code);
    const out = (await fn({ ...JsxRuntime })) as { default: () => null };
    return renderToStaticMarkup(createElement(out.default));
  }

  test('keeps text that parses as a directive', async () => {
    expect(await render('Open localhost:3000 at **10:30**, in 16:9.')).toBe(
      '<p>Open localhost:3000 at <strong>10:30</strong>, in 16:9.</p>',
    );
    expect(await render(':abbr[HTML *5*]{title="x"}')).toBe(
      '<p>:abbr[HTML <em>5</em>]{title=&quot;x&quot;}</p>',
    );
    expect(await render('a:b[ *x* ] :c[] :d[]{} :e{x=1} :f[a [b] c]')).toBe(
      '<p>a:b[ <em>x</em> ] :c[] :d[]{} :e{x=1} :f[a [b] c]</p>',
    );
  });

  test('keeps the element that a plugin gives a directive', async () => {
    const options: Parameters<typeof applySatteriPreset>[0] = {
      mdastPlugins: [
        {
          name: 'kbd',
          textDirective(node, ctx) {
            if (node.name === 'kbd') ctx.setProperty(node, 'data', { hName: 'kbd' });
          },
        },
      ],
    };

    expect(await render('press :kbd[K] at 10:30', options)).toBe(
      '<p>press <kbd>K</kbd> at 10:30</p>',
    );
    expect(await render(String.raw`:foo[:kbd[K]]{a="b\"c"} :foo[:kbd[K]]{a=b{c}`, options)).toBe(
      String.raw`<p>:foo[<kbd>K</kbd>]{a=&quot;b\&quot;c&quot;} :foo[<kbd>K</kbd>]{a=b{c}</p>`,
    );
  });

  test('keeps the elements that a plugin puts at the edges of a label', async () => {
    const options: Parameters<typeof applySatteriPreset>[0] = {
      mdastPlugins: [
        {
          name: 'kbd',
          textDirective(node, ctx) {
            if (node.name !== 'kbd') return;
            // generated, so it has no position
            ctx.replaceNode(node, {
              type: 'mdxJsxTextElement',
              name: 'kbd',
              attributes: [],
              children: [{ type: 'text', value: 'K' }],
            });
          },
        },
      ],
    };

    expect(await render(':foo[:kbd[K]]', options)).toBe('<p>:foo[<kbd>K</kbd>]</p>');
    expect(await render(String.raw`:foo[:kbd[K]]{a="b\"]c"} :foo[:kbd[K]]{a=b{c}`, options)).toBe(
      String.raw`<p>:foo[<kbd>K</kbd>]{a=&quot;b\&quot;]c&quot;} :foo[<kbd>K</kbd>]{a=b{c}</p>`,
    );
    expect(await render(':foo[:kbd[K]]{a=b]c}', options)).toBe('<p>:foo[<kbd>K</kbd>]{a=b]c}</p>');
    expect(await render(String.raw`:foo[a [b\]] :kbd[K]]{x}`, options)).toBe(
      '<p>:foo[a [b]] <kbd>K</kbd>]{x}</p>',
    );
    expect(await render(':foo[:kbd[K]{a="b"} or *x* :kbd[K]]{title="a ] }"}', options)).toBe(
      '<p>:foo[<kbd>K</kbd> or <em>x</em> <kbd>K</kbd>]{title=&quot;a ] }&quot;}</p>',
    );
  });
});

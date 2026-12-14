// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, onTestFinished, test, vi } from 'vitest';
import type { Highlighter } from 'fumadocs-core/highlight';
import { CodeBlock, Pre } from '../src/components/codeblock';
import { ServerCodeBlock } from '../src/components/codeblock.rsc';
import { DynamicCodeBlock } from '../src/components/dynamic-codeblock';

test('code blocks are focusable without being unnamed region landmarks', () => {
  const html = renderToStaticMarkup(
    <>
      <CodeBlock title="source.config.ts">
        <Pre>a</Pre>
      </CodeBlock>
      <CodeBlock>
        <Pre>b</Pre>
      </CodeBlock>
    </>,
  );

  expect(html).not.toContain('role="region"');
  expect(html.match(/tabindex="0"/g)).toHaveLength(2);
});

test('ServerCodeBlock supports inline Highlights options and custom highlighter', async () => {
  const defaultHtml = renderToStaticMarkup(
    await ServerCodeBlock({ lang: 'ts', code: 'const a = 1;' }),
  );
  expect(defaultHtml).toContain('--shiki-light:#d73a49');

  const themedHtml = renderToStaticMarkup(
    await ServerCodeBlock({
      lang: 'ts',
      code: 'const a = 1;',
      themes: { light: 'github-light', dark: 'catppuccin-mocha' },
      transformers: [
        {
          name: 'attr',
          pre(node) {
            node.properties['data-server'] = 'ok';
          },
        },
      ],
    }),
  );
  expect(themedHtml).toContain('data-server="ok"');
  expect(themedHtml).toContain('--shiki-dark:#cba6f7');

  const custom: Highlighter = {
    codeToHast: (code, { lang }) => ({
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'pre',
          properties: { 'data-lang': lang },
          children: [{ type: 'text', value: code }],
        },
      ],
    }),
  };
  const customHtml = renderToStaticMarkup(
    await ServerCodeBlock({ lang: 'ts', code: 'hello', highlighter: custom }),
  );
  expect(customHtml).toContain('data-lang="ts"');
  expect(customHtml).toContain('hello');
});

test('DynamicCodeBlock highlights with default and custom Highlights options in jsdom', async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  onTestFinished(() => {
    act(() => root.unmount());
    document.body.replaceChildren();
  });

  await act(async () => {
    root.render(
      <>
        <DynamicCodeBlock lang="ts" code="const a = 1;" />
        <DynamicCodeBlock
          lang="ts"
          code="const b = 2;"
          options={{
            themes: { light: 'github-light', dark: 'catppuccin-mocha' },
            transformers: [
              {
                name: 'tag',
                pre(node) {
                  node.properties['data-dynamic'] = 'ok';
                },
              },
            ],
          }}
        />
      </>,
    );
  });

  await vi.waitFor(() => {
    const figures = container.querySelectorAll('figure.shiki');
    expect(figures).toHaveLength(2);
    expect(figures[0].innerHTML).toContain('--shiki-light:#d73a49');
    expect(figures[1].innerHTML).toContain('--shiki-dark:#cba6f7');
  });

  const figures = container.querySelectorAll('figure.shiki');
  expect(figures[1].getAttribute('data-dynamic')).toBe('ok');
});

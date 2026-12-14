import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import type { Highlighter } from 'fumadocs-core/highlight';
import { CodeBlock, Pre } from '../src/components/codeblock';
import { ServerCodeBlock } from '../src/components/codeblock.rsc';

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
  const html = renderToStaticMarkup(
    await ServerCodeBlock({
      lang: 'ts',
      code: 'const a = 1;',
      themes: { light: 'github-light', dark: 'catppuccin-mocha' },
      transformers: [{ name: 'attr', pre: (node) => void (node.properties['data-server'] = 'ok') }],
    }),
  );
  expect(html).toContain('data-server="ok"');
  expect(html).toContain('--shiki-dark:#cba6f7');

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

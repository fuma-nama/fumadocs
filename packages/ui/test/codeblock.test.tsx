import { renderToStaticMarkup } from 'react-dom/server';
import { prerender } from 'react-dom/static';
import { expect, test, vi } from 'vitest';
import type { Highlighter } from 'fumadocs-core/highlight';
import { CodeBlock, Pre } from '../src/components/codeblock';
import { DynamicCodeBlock } from '../src/components/dynamic-codeblock.core';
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

test('DynamicCodeBlock shows plain code when the highlighter fails to load', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const highlighter: Highlighter = {
    loadLanguage: () => Promise.reject(new Error('blocked by the CSP')),
    codeToHast() {
      throw new Error('not loaded');
    },
  };
  // React renders the same fallback for an error that isn't handled
  const onError = vi.fn();
  const { prelude } = await prerender(
    <DynamicCodeBlock lang="ts" code={'const a = 1;\nconst b = 2;'} highlighter={highlighter} />,
    { onError },
  );
  expect(onError).not.toHaveBeenCalled();
  expect(await new Response(prelude).text()).toContain(
    '<span class="line">const a = 1;</span>\n<span class="line">const b = 2;</span>',
  );
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});

import { expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createHighlights } from '@/highlight/highlights';
import { toJsx } from '@/utils/hast-to-jsx';

// in its own file, Highlights keeps what other tests compiled
test('shows plain text where WebAssembly is blocked, other errors are not hidden', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const compile = vi.spyOn(WebAssembly, 'compile');
  compile.mockRejectedValueOnce(new Error('out of memory'));
  await expect(createHighlights().loadLanguage('ts')).rejects.toThrow('out of memory');

  compile.mockRejectedValue(new WebAssembly.CompileError('blocked by the CSP'));
  const highlighter = createHighlights({
    transformers: [{ line: (node) => void (node.properties['data-line'] = '') }],
  });
  await Promise.all([highlighter.loadLanguage('ts'), highlighter.loadLanguage('css')]);
  expect(warn).toHaveBeenCalledOnce();
  const root = highlighter.codeToHast('const a = 1;\r\n\nb', { lang: 'ts', meta: { title: 'a' } });
  expect(renderToStaticMarkup(toJsx(root))).toMatchInlineSnapshot(`
    "<pre class="shiki shiki-themes github-light github-dark" style="background-color:inherit;color:inherit" tabindex="0" title="a"><code><span class="line" data-line=""><span>const a = 1;</span></span>
    <span class="line" data-line=""></span>
    <span class="line" data-line=""><span>b</span></span></code></pre>"
  `);
});

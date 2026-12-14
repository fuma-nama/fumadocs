import { describe, expect, test } from 'vitest';
import type { Root } from 'hast';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Language, ThemeFamily } from '@pierre/highlights/core';
import tsLang from '@pierre/highlights/langs/typescript';
import { toJsx } from '@/utils/hast-to-jsx';
import { createHighlights } from '@/highlight/highlights';
import { highlight, highlightHast, type Highlighter } from '@/highlight';

const toHtml = (root: Root) => renderToStaticMarkup(toJsx(root));

describe('createHighlights', () => {
  test('supports string themes, ThemeFamily without name, and unknown theme errors', async () => {
    const single = createHighlights({ theme: 'github-dark' });
    await single.loadLanguage('ts');
    expect(toHtml(single.codeToHast('const a = 1;', { lang: 'ts' }))).toContain('color:#f97583');

    const family: ThemeFamily = {
      themes: [
        {
          id: 'custom-light',
          name: 'Custom Light',
          appearance: 'light',
          style: {
            foreground: '#222222',
            background: '#ffffff',
            syntax: { keyword: { color: '#0000ff' } },
          },
        },
      ],
    };
    const dual = createHighlights({ themes: { light: family, dark: 'catppuccin-mocha' } });
    await dual.loadLanguage('ts');
    const html = toHtml(dual.codeToHast('const a = 1;', { lang: 'ts' }));
    expect(html).toContain('shiki-themes custom-light catppuccin-mocha');
    expect(html).toContain('--shiki-light:#0000ff');
    expect(html).toContain('--shiki-dark:#cba6f7');

    await expect(createHighlights({ theme: 'not-a-theme' }).loadLanguage('ts')).rejects.toThrow(
      'no theme named "not-a-theme"',
    );
    await expect(createHighlights({ theme: 'toString' }).loadLanguage('ts')).rejects.toThrow(
      'no theme named "toString"',
    );
  });

  test('forwards Highlights options, transformers, custom langs, and override()', async () => {
    const order: string[] = [];
    const customLang: Language = { name: 'dsl', aliases: { dsl: 174 }, wasm: tsLang.wasm };
    const h = createHighlights({
      themes: { light: 'github-light', dark: 'github-dark' },
      cssVariablePrefix: '--code-',
      defaultColor: 'light',
      tokenizeMaxLineLength: 10,
      langs: [customLang],
      transformers: [
        {
          name: 'post',
          enforce: 'post',
          pre: () => {
            order.push('post');
          },
        },
        {
          name: 'pre',
          enforce: 'pre',
          pre: () => {
            order.push('pre');
          },
        },
      ],
    });
    await h.loadLanguage('dsl');

    const html = toHtml(h.codeToHast('const a=1', { lang: 'dsl' }));
    expect(order).toEqual(['pre', 'post']);
    expect(html).toContain('color:#d73a49');
    expect(html).toContain('--code-dark:#f97583');
    expect(toHtml(h.codeToHast('const veryLongVariable = 1;', { lang: 'dsl' }))).not.toContain(
      '#d73a49',
    );

    const single = h.override({ theme: 'github-dark', transformers: [] });
    await single.loadLanguage('ts');
    expect(toHtml(single.codeToHast('const a = 1;', { lang: 'ts' }))).toContain(
      'class="shiki github-dark"',
    );

    const dual = single.override({ themes: { light: 'github-light', dark: 'github-dark' } });
    await dual.loadLanguage('ts');
    expect(toHtml(dual.codeToHast('const a = 1;', { lang: 'ts' }))).toContain(
      'shiki-themes github-light github-dark',
    );
  });
});

describe('highlight and highlightHast', () => {
  test('supports default options, inline HighlightsOptions, and custom highlighter', async () => {
    expect(toHtml(await highlightHast('const a = 1;', { lang: 'ts' }))).toContain(
      '--shiki-light:#d73a49',
    );

    const inlineHtml = renderToStaticMarkup(
      await highlight('const a = 1;', {
        lang: 'ts',
        themes: { light: 'github-light', dark: 'catppuccin-mocha' },
        transformers: [
          {
            name: 'tag',
            pre(node) {
              node.properties['data-inline'] = 'yes';
            },
          },
        ],
      }),
    );
    expect(inlineHtml).toContain('data-inline="yes"');
    expect(inlineHtml).toContain('--shiki-dark:#cba6f7');

    const custom: Highlighter = {
      codeToHast: (code, { lang }) => ({
        type: 'root',
        children: [
          {
            type: 'element',
            tagName: 'pre',
            properties: { 'data-custom': lang },
            children: [{ type: 'text', value: code }],
          },
        ],
      }),
    };
    expect(
      renderToStaticMarkup(await highlight('hello', { lang: 'ts', highlighter: custom })),
    ).toBe('<pre data-custom="ts">hello</pre>');
  });
});

import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Root } from 'hast';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Language, Theme, ThemeFamily } from '@pierre/highlights/core';
import tsLang from '@pierre/highlights/langs/typescript';
import githubLight from '@pierre/highlights/themes/github-light';
import githubDark from '@pierre/highlights/themes/github-dark';
import { themes as themeLoaders } from '@pierre/highlights/themes/loader';
import { toJsx } from '@/utils/hast-to-jsx';
import { createHighlights } from '@/highlight/highlights';
import { highlight, highlightHast, type Highlighter } from '@/highlight';

function toHtml(root: Root): string {
  return renderToStaticMarkup(toJsx(root));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createHighlights', () => {
  test('supports string theme names and throws on unknown names', async () => {
    const single = createHighlights({ theme: 'github-dark' });
    await single.loadLanguage('ts');
    const singleHtml = toHtml(single.codeToHast('const a = 1;', { lang: 'ts' }));
    expect(singleHtml).toContain('class="shiki github-dark"');
    expect(singleHtml).toContain('color:#f97583');

    const dual = createHighlights({
      themes: { light: 'github-light', dark: 'catppuccin-mocha' },
    });
    await dual.loadLanguage('ts');
    const dualHtml = toHtml(dual.codeToHast('const a = 1;', { lang: 'ts' }));
    expect(dualHtml).toContain('shiki-themes github-light catppuccin-mocha');
    expect(dualHtml).toContain('--shiki-light:#d73a49');
    expect(dualHtml).toContain('--shiki-dark:#cba6f7');

    await expect(createHighlights({ theme: 'not-a-theme' }).loadLanguage('ts')).rejects.toThrow(
      'no theme named "not-a-theme"',
    );
    await expect(createHighlights({ theme: 'toString' }).loadLanguage('ts')).rejects.toThrow(
      'no theme named "toString"',
    );
  });

  test('supports Theme and ThemeFamily with and without name', async () => {
    const customTheme: Theme = {
      name: 'My Custom Theme',
      appearance: 'dark',
      style: {
        foreground: '#eeeeee',
        background: '#111111',
        syntax: { keyword: { color: '#ff0000' } },
      },
    };
    const familyWithoutName: ThemeFamily = {
      themes: [
        {
          id: 'family-member',
          name: 'Member Light',
          appearance: 'light',
          style: {
            foreground: '#222222',
            background: '#ffffff',
            syntax: { keyword: { color: '#0000ff' } },
          },
        },
      ],
    };
    const familyWithName: ThemeFamily = {
      name: 'Ignored Family Name',
      themes: [
        {
          name: 'Member Dark',
          appearance: 'dark',
          style: {
            foreground: '#ffffff',
            background: '#000000',
            syntax: { keyword: { color: '#00ff00' } },
          },
        },
      ],
    };

    const h1 = createHighlights({ theme: customTheme });
    await h1.loadLanguage('ts');
    const html1 = toHtml(h1.codeToHast('const a = 1;', { lang: 'ts' }));
    expect(html1).toContain('class="shiki my-custom-theme"');
    expect(html1).toContain('color:#ff0000');

    const h2 = createHighlights({ theme: familyWithoutName });
    await h2.loadLanguage('ts');
    const html2 = toHtml(h2.codeToHast('const a = 1;', { lang: 'ts' }));
    expect(html2).toContain('class="shiki family-member"');
    expect(html2).toContain('color:#0000ff');

    const h3 = createHighlights({
      themes: { light: familyWithoutName, dark: familyWithName },
    });
    await h3.loadLanguage('ts');
    const html3 = toHtml(h3.codeToHast('const a = 1;', { lang: 'ts' }));
    expect(html3).toContain('shiki-themes family-member member-dark');
    expect(html3).toContain('--shiki-light:#0000ff');
    expect(html3).toContain('--shiki-dark:#00ff00');
  });

  test('forwards cssVariablePrefix, defaultColor, tokenizeMaxLineLength, and transformers', async () => {
    const order: string[] = [];
    const h = createHighlights({
      themes: { light: githubLight, dark: githubDark },
      cssVariablePrefix: '--code-',
      defaultColor: 'light',
      tokenizeMaxLineLength: 10,
      transformers: [
        {
          name: 'post',
          enforce: 'post',
          pre(node) {
            order.push('post');
            node.properties['data-post'] = '1';
          },
        },
        {
          name: 'pre',
          enforce: 'pre',
          pre(node) {
            order.push('pre');
            node.properties['data-pre'] = '1';
          },
        },
      ],
    });
    await h.loadLanguage('ts');

    const shortHtml = toHtml(h.codeToHast('const x=1', { lang: 'ts' }));
    expect(order).toEqual(['pre', 'post']);
    expect(shortHtml).toContain('data-pre="1"');
    expect(shortHtml).toContain('data-post="1"');
    expect(shortHtml).toContain('color:#d73a49');
    expect(shortHtml).toContain('--code-dark:#f97583');

    const longHtml = toHtml(h.codeToHast('const veryLongVariableName = 1;', { lang: 'ts' }));
    expect(longHtml).not.toContain('#d73a49');

    const overridden = h.override({ theme: 'github-dark', transformers: [] });
    await overridden.loadLanguage('ts');
    expect(toHtml(overridden.codeToHast('const a = 1;', { lang: 'ts' }))).toContain(
      'class="shiki github-dark"',
    );

    const backToDual = overridden.override({
      themes: { light: 'github-light', dark: 'github-dark' },
    });
    await backToDual.loadLanguage('ts');
    expect(toHtml(backToDual.codeToHast('const a = 1;', { lang: 'ts' }))).toContain(
      'shiki-themes github-light github-dark',
    );
  });

  test('isolates custom langs from the shared built-in language pool', async () => {
    const customLang: Language = {
      name: 'my-custom-dsl',
      aliases: { 'my-custom-dsl': 174 },
      wasm: tsLang.wasm,
    };

    const custom = createHighlights({ langs: [customLang] });
    await custom.loadLanguage('my-custom-dsl', 'python');

    const customDslHtml = toHtml(custom.codeToHast('const a = 1;', { lang: 'my-custom-dsl' }));
    expect(customDslHtml).toContain('--shiki-light:#d73a49');

    const pythonHtml = toHtml(custom.codeToHast('def foo(): pass', { lang: 'python' }));
    expect(pythonHtml).toContain('--shiki-light:#d73a49');

    const shared = createHighlights();
    await shared.loadLanguage('ts');
    const sharedHtml = toHtml(shared.codeToHast('const a = 1;', { lang: 'my-custom-dsl' }));
    expect(sharedHtml).not.toContain('#d73a49');

    const overridden = custom.override({ theme: 'github-dark' });
    await overridden.loadLanguage('my-custom-dsl');
    expect(toHtml(overridden.codeToHast('const a = 1;', { lang: 'my-custom-dsl' }))).toContain(
      'color:#f97583',
    );
  });

  test('does not merge whitespace with underline or strikethrough tokens', async () => {
    const h = createHighlights({ theme: 'github-light' });
    await h.loadLanguage('ansi');

    const leadingSpace = toHtml(h.codeToHast('  \x1b[4mhello\x1b[0m', { lang: 'ansi' }));
    expect(leadingSpace).toContain('>  </span>');
    expect(leadingSpace).toContain('text-decoration:underline">hello</span>');

    const underlinedSpace = toHtml(h.codeToHast('\x1b[4m  \x1b[0mhello', { lang: 'ansi' }));
    expect(underlinedSpace).toContain('text-decoration:underline">  </span>');
    expect(underlinedSpace).not.toContain('text-decoration:underline">  hello');
  });

  test('only invokes individual theme loaders when string theme names are used', async () => {
    const spy = vi.spyOn(themeLoaders, 'github-dark');

    await createHighlights().loadLanguage('ts');
    await createHighlights({ themes: { light: githubLight, dark: githubDark } }).loadLanguage('ts');
    await createHighlights({ theme: githubDark }).loadLanguage('ts');
    expect(spy).not.toHaveBeenCalled();

    await createHighlights({ theme: 'github-dark' }).loadLanguage('ts');
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('highlight and highlightHast', () => {
  test('supports default options, inline HighlightsOptions, and custom highlighter', async () => {
    const defaultHtml = toHtml(await highlightHast('const a = 1;', { lang: 'ts' }));
    expect(defaultHtml).toContain('--shiki-light:#d73a49');

    const inlineHtml = renderToStaticMarkup(
      await highlight('const a = 1;', {
        lang: 'ts',
        themes: { light: 'github-light', dark: 'catppuccin-mocha' },
        cssVariablePrefix: '--hl-',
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
    expect(inlineHtml).toContain('--hl-dark:#cba6f7');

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
    const customHtml = renderToStaticMarkup(
      await highlight('hello', { lang: 'ts', highlighter: custom }),
    );
    expect(customHtml).toBe('<pre data-custom="ts">hello</pre>');
  });
});

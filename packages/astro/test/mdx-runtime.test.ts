import { expect, it, vi } from 'vitest';
import { jsx } from 'astro/jsx-runtime';
import { asMarkdown } from 'fumadocs-core/server';
import { renderMarkdown } from '@/mdx-runtime';

// `@astrojs/runtime` marks its nodes with a symbol since 0.1.6, with a text key before
vi.mock('astro/jsx-runtime', () => {
  const AstroJSX = Symbol.for('astro:jsx');
  return {
    AstroJSX,
    jsx: (type: unknown, props: object) => ({ [AstroJSX]: true, type, props }),
  };
});

it('renders the nodes of Astro into Markdown', async () => {
  const markdown = await renderMarkdown(() => {
    if (!asMarkdown()) return null;
    // the types are of the installed version
    return jsx('p', { children: ['Hello ', jsx('strong', { children: 'World' })] }) as never;
  }, {});

  expect(markdown).toBe('Hello **World**');
});

import { loader } from 'fumadocs-core/source';
import JSZip from 'jszip';
import { expect, test } from 'vitest';
import { exportEpub } from '../src';

test('links to exported pages open their chapters', async () => {
  const source = loader(
    {
      files: [
        { type: 'page', path: 'index.md', data: { title: 'Start' } },
        { type: 'page', path: 'guides/setup.md', data: { title: 'Setup' } },
        { type: 'page', path: 'advanced.md', data: { title: 'Advanced' } },
      ],
    },
    {
      baseUrl: '/docs',
    },
  );
  const book = await exportEpub({
    source,
    title: 'Documentation',
    excludePages: (page) => page.path === 'advanced.md',
    getMarkdown: (page) =>
      page.path === 'index.md'
        ? '[a](./guides/setup.md#details) [b][setup] [c](/docs/advanced) [d](./setup.md) [e](#intro)\n\n[setup]: /docs/guides/setup'
        : '[back](./index.md)',
  });

  const zip = await JSZip.loadAsync(book);
  const start = await zip.file('OEBPS/chapter-1.xhtml')!.async('string');
  expect(start).toContain('<a href="chapter-2.xhtml#details">a</a>');
  expect(start).toContain('<a href="chapter-2.xhtml">b</a>');
  // excluded pages and links to no page keep their href
  expect(start).toContain('<a href="/docs/advanced">c</a>');
  expect(start).toContain('<a href="./setup.md">d</a>');
  expect(start).toContain('<a href="#intro">e</a>');
  // relative to its own folder, not the root
  const setup = await zip.file('OEBPS/chapter-2.xhtml')!.async('string');
  expect(setup).toContain('<a href="./index.md">back</a>');
});

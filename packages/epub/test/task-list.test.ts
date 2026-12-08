import { loader } from 'fumadocs-core/source';
import JSZip from 'jszip';
import { expect, test } from 'vitest';
import { exportEpub } from '../src';

test('preserves completed and pending tasks in the exported chapter', async () => {
  const source = loader({
    baseUrl: '/docs',
    source: { files: [{ type: 'page', path: 'setup.md', data: { title: 'Setup' } }] },
  });
  const book = await exportEpub({
    source,
    title: 'Documentation',
    getMarkdown: () =>
      ['- [x] Install dependencies', '  - [ ] Configure the environment', '- Read the guide'].join(
        '\n',
      ),
  });

  const zip = await JSZip.loadAsync(book);
  const [entry] = zip.file(/^OEBPS\/(?!toc\.xhtml$)[^/]+\.xhtml$/);
  const chapter = await entry.async('string');

  expect(chapter).toContain('[x] Install dependencies');
  expect(chapter).toContain('[ ] Configure the environment');
  expect(chapter).toContain('<li>Read the guide</li>');
  expect(chapter).not.toContain('<input');
});

import { loader } from 'fumadocs-core/source';
import { expect, test } from 'vitest';
import { createEpubExportAPI } from '../src';

const source = loader(
  {
    files: [{ type: 'page', path: 'index.md', data: { title: 'Documentation' } }],
  },
  {
    baseUrl: '/docs',
  },
);

test.each([
  [undefined, 'attachment; filename="docs.epub"'],
  [
    "Türkçe kılavuz (yazar'ın).epub",
    'attachment; filename="docs.epub"; filename*=UTF-8\'\'T%C3%BCrk%C3%A7e%20k%C4%B1lavuz%20%28yazar%27%C4%B1n%29.epub',
  ],
])('sets the EPUB attachment filename for %s', async (filename, expected) => {
  const { GET } = createEpubExportAPI({
    source,
    title: 'Documentation',
    secret: 'test-secret',
    filename,
    getMarkdown: () => 'Documentation contents.',
  });
  const response = await GET(
    new Request('https://example.com/epub', {
      headers: { Authorization: 'Bearer test-secret' },
    }),
  );

  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Disposition')).toBe(expected);
  expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);
});

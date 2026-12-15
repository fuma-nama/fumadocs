import { loader } from 'fumadocs-core/source';
import { expect, test } from 'vitest';
import { exportEpub } from '../src';

test('exports the chapters for the requested source language', async () => {
  const source = loader(
    {
      files: [
        { type: 'page', path: 'guide.md', data: { title: 'English guide' } },
        { type: 'page', path: 'guide.fr.md', data: { title: 'Guide français' } },
      ],
    },
    {
      baseUrl: '/docs',
      i18n: { languages: ['en', 'fr'], defaultLanguage: 'en' },
    },
  );
  const titles: string[] = [];

  const book = await exportEpub({
    source,
    title: 'Documentation',
    language: 'fr',
    getMarkdown(page) {
      titles.push(page.data.title);
      return page.data.title;
    },
  });

  expect(titles).toEqual(['Guide français']);
  expect(book.byteLength).toBeGreaterThan(0);
});

import { loader } from 'fumadocs-core/source';
import JSZip from 'jszip';
import { expect, test } from 'vitest';
import { exportEpub } from '../src';

test('links to other exported chapters inside the book', async () => {
  const source = loader({
    baseUrl: '/docs',
    source: {
      files: [
        { type: 'page', path: 'start.md', data: { title: 'Start' } },
        { type: 'page', path: 'guides/setup.md', data: { title: 'Setup' } },
        { type: 'page', path: 'advanced.md', data: { title: 'Advanced' } },
        { type: 'page', path: 'empty.md', data: { title: 'Empty' } },
      ],
    },
  });
  const book = await exportEpub({
    source,
    title: 'Documentation',
    excludePages: (page) => page.path === 'advanced.md',
    getMarkdown(page) {
      if (page.path === 'start.md') {
        return [
          '[Relative](./guides/setup.md#details)',
          '[Absolute][setup]',
          '[Excluded](/docs/advanced)',
          '[Empty](./empty.md)',
          '[Outside](https://example.com/docs/guides/setup)',
          '[Local](#details)',
          '',
          '[setup]: /docs/guides/setup',
        ].join('\n');
      }
      if (page.path === 'guides/setup.md') return '<h2 id="details">Setup details</h2>';
    },
  });

  const zip = await JSZip.loadAsync(book);
  const chapters = await Promise.all(
    zip.file(/^OEBPS\/(?!toc\.xhtml$)[^/]+\.xhtml$/).map(async (file) => ({
      filename: file.name.slice('OEBPS/'.length),
      html: await file.async('string'),
    })),
  );
  const start = chapters.find((chapter) => chapter.html.includes('>Relative</a>'));
  const setup = chapters.find((chapter) => chapter.html.includes('id="details">Setup details'));

  expect(chapters).toHaveLength(2);
  expect(start?.html).toContain(`href="${setup?.filename}#details">Relative</a>`);
  expect(start?.html).toContain(`href="${setup?.filename}">Absolute</a>`);
  expect(start?.html).toContain('href="/docs/advanced">Excluded</a>');
  expect(start?.html).toContain('href="./empty.md">Empty</a>');
  expect(start?.html).toContain('href="https://example.com/docs/guides/setup">Outside</a>');
  expect(start?.html).toContain('href="#details">Local</a>');
});

test.each(['relative', 'absolute', 'mixed'])('links localized chapters (%s URLs)', async (urls) => {
  const source = loader({
    baseUrl: '/docs',
    url(slugs) {
      const pathname = `/docs/${slugs.join('/')}`;
      if (urls === 'absolute' || (urls === 'mixed' && slugs.at(-1) === 'start')) {
        return `https://example.com${pathname}`;
      }
      return pathname;
    },
    i18n: { languages: ['en'], defaultLanguage: 'en', parser: 'dir', hideLocale: 'always' },
    source: {
      files: [
        { type: 'page', path: 'en/guide/start.md', data: { title: 'Start' } },
        { type: 'page', path: 'en/guide/setup.md', data: { title: 'Setup' } },
        { type: 'page', path: 'en/missing.md', data: { title: 'Other page' } },
      ],
    },
  });
  const book = await exportEpub({
    source,
    title: 'Documentation',
    getMarkdown(page) {
      if (page.path === 'en/guide/start.md') {
        return [
          '[Setup](setup.md?mode=quick#details)',
          '[Root relative](/docs/guide/setup#details)',
          '[Missing](./missing.md)',
        ].join('\n\n');
      }
      if (page.path === 'en/guide/setup.md') return 'Setup chapter text';
      return 'Other chapter text';
    },
  });

  const zip = await JSZip.loadAsync(book);
  const chapters = await Promise.all(
    zip.file(/^OEBPS\/(?!toc\.xhtml$)[^/]+\.xhtml$/).map(async (file) => ({
      filename: file.name.slice('OEBPS/'.length),
      html: await file.async('string'),
    })),
  );
  const start = chapters.find((chapter) => chapter.html.includes('>Setup</a>'));
  const setup = chapters.find((chapter) => chapter.html.includes('Setup chapter text'));

  expect(chapters).toHaveLength(3);
  expect(start?.html).toContain(`href="${setup?.filename}?mode=quick#details">Setup</a>`);
  expect(start?.html).toContain(`href="${setup?.filename}#details">Root relative</a>`);
  expect(start?.html).toContain('href="./missing.md">Missing</a>');
});

test('keeps chapter links in the source locale when chapter URLs match', async () => {
  const source = loader({
    baseUrl: '/docs',
    i18n: {
      languages: ['en', 'fr'],
      defaultLanguage: 'en',
      hideLocale: 'always',
      fallbackLanguage: null,
    },
    pageTree: { transformers: [{ root: (node) => ({ ...node, children: [] }) }] },
    source: {
      files: [
        { type: 'page', path: 'start.en.md', data: { title: 'Start' } },
        { type: 'page', path: 'setup.en.md', data: { title: 'English setup' } },
        { type: 'page', path: 'setup.fr.md', data: { title: 'French setup' } },
      ],
    },
  });
  const book = await exportEpub({
    source,
    title: 'Documentation',
    getMarkdown(page) {
      if (page.path === 'start.en.md') return '[Setup](/docs/setup)';
      return page.data.title;
    },
  });

  const zip = await JSZip.loadAsync(book);
  const chapters = await Promise.all(
    zip.file(/^OEBPS\/(?!toc\.xhtml$)[^/]+\.xhtml$/).map(async (file) => ({
      filename: file.name.slice('OEBPS/'.length),
      html: await file.async('string'),
    })),
  );
  const start = chapters.find((chapter) => chapter.html.includes('>Setup</a>'));
  const setup = chapters.find((chapter) => chapter.html.includes('<p>English setup</p>'));

  expect(chapters).toHaveLength(3);
  expect(start?.html).toContain(`href="${setup?.filename}">Setup</a>`);
});

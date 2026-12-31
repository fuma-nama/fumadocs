import { dynamicLoader } from 'fumadocs-core/source/dynamic';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import type { ReactNode } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createLinear } from '../src';
import { createClient, doc } from './fixtures';

const overview = `# Overview

Read https://linear.app/acme/document/install-b00000000000 and [the options](https://linear.app/acme/document/configure-c00000000000#options), not https://linear.app/acme/document/secret-z00000000000.

![Diagram](https://uploads.linear.app/org/file-1/upload-1)

+++ Advanced **setup**

## Hidden

Collapsed text

+++

+++ Troubleshooting

Restart it

+++

Last paragraph`;

const documents = [
  doc('a', 'Getting Started', { sortOrder: 2 }),
  doc('b', 'Install', {
    parentDocument: { id: 'a' },
    subDocumentSortOrder: 1,
    content: 'Back to https://linear.app/acme/document/overview-d00000000000',
  }),
  doc('c', 'Configure', { parentDocument: { id: 'a' }, subDocumentSortOrder: 0 }),
  doc('d', 'Overview', { sortOrder: 1, icon: '📘', content: overview }),
  doc('e', 'Overview', { sortOrder: 3, icon: 'Document' }),
  doc('f', 'Orphan Page', { parentDocument: { id: 'private' }, sortOrder: 4 }),
];

function createSource({ pageSize, fileRoute }: { pageSize?: number; fileRoute?: string } = {}) {
  const fixture = createClient(documents, { pageSize });
  const linear = createLinear({ client: fixture.client, rehypeCodeOptions: false, fileRoute });
  const source = linear.dynamicSource({ filter: { project: { id: { eq: 'docs' } } } });
  return { ...fixture, source };
}

async function renderHtml(node: ReactNode): Promise<string> {
  const stream = await renderToReadableStream(node);
  await stream.allReady;
  return new Response(stream).text();
}

describe('dynamicSource', () => {
  it('pages the documents matching the filter and the pages under them', async () => {
    const { source, rawRequest } = createSource({ pageSize: 4 });
    await source.files();

    const filter = { project: { id: { eq: 'docs' } } };
    const or = [filter];
    for (let i = 1; i < 5; i++) or.push({ parentDocument: or[i - 1] } as never);
    expect(rawRequest).toHaveBeenCalledTimes(2);
    expect(rawRequest.mock.calls[0][1]).toEqual({ filter: { or }, after: undefined });
    expect(rawRequest.mock.calls[1][1]).toEqual({ filter: { or }, after: '4' });
  });

  it('places pages under their document in the order of Linear', async () => {
    const files = await createSource().source.files();

    expect(
      files.map((file) => [file.path, file.type === 'meta' ? file.data.pages : undefined]),
    ).toEqual([
      ['overview.mdx', undefined],
      ['getting-started/index.mdx', undefined],
      ['getting-started/configure.mdx', undefined],
      ['getting-started/install.mdx', undefined],
      ['getting-started/meta.json', ['configure', 'install']],
      ['overview-e00000000000.mdx', undefined],
      ['orphan-page.mdx', undefined],
      ['meta.json', ['overview', 'getting-started', 'overview-e00000000000', 'orphan-page']],
    ]);
  });

  it('names pages by titles of any language', async () => {
    const { client } = createClient(
      ['Établir ❤️ Fumadocs', 'バス', 'パス', '설치 가이드', 'हिन्दी गाइड', 'Начальный гайд'].map(
        (title, i) => doc(String(i), title, { sortOrder: i }),
      ),
    );
    const files = await createLinear({ client }).dynamicSource({ filter: {} }).files();

    expect(files.at(-1)?.data).toEqual({
      pages: ['etablir-fumadocs', 'バス', 'パス', '설치-가이드', 'हिन्दी-गाइड', 'начальный-гайд'],
    });
  });

  it('names each page apart from its siblings and the index of its folder', async () => {
    const { client } = createClient([
      doc('a', 'Guide'),
      doc('b', 'Index', { parentDocument: { id: 'a' } }),
      doc('c', 'FAQ e00000000000', { sortOrder: 1 }),
      doc('d', 'FAQ', { sortOrder: 2 }),
      doc('e', 'FAQ', { sortOrder: 3 }),
    ]);
    const files = await createLinear({ client }).dynamicSource({ filter: {} }).files();

    expect(files.map((file) => file.path)).toEqual([
      'guide/index.mdx',
      'guide/index-b00000000000.mdx',
      'guide/meta.json',
      'faq-e00000000000.mdx',
      'faq.mdx',
      'faq-e00000000000-e00000000000.mdx',
      'meta.json',
    ]);
  });

  it('builds a page tree with folders named after their document', async () => {
    const loader = await dynamicLoader(createSource().source, { baseUrl: '/docs' }).get();

    expect(loader.getPageTree().children).toMatchObject([
      { type: 'page', name: 'Overview', url: '/docs/overview' },
      {
        type: 'folder',
        name: 'Getting Started',
        index: { url: '/docs/getting-started' },
        children: [
          { name: 'Configure', url: '/docs/getting-started/configure' },
          { name: 'Install', url: '/docs/getting-started/install' },
        ],
      },
      { type: 'page', name: 'Overview', url: '/docs/overview-e00000000000' },
      { type: 'page', name: 'Orphan Page', url: '/docs/orphan-page' },
    ]);
    expect(loader.getPage(['overview'])?.data).toMatchObject({
      icon: '📘',
      linear: { id: 'd', createdAt: new Date('2026-12-01T00:00:00.000Z') },
    });
    expect(loader.getPage(['overview-e00000000000'])?.data.icon).toBeUndefined();
  });

  it('renders Markdown with links between documents and files', async () => {
    const loader = await dynamicLoader(createSource().source, { baseUrl: '/docs' }).get();
    const page = loader.getPage(['overview'])!;
    const loaded = await page.data.load();
    expect(page.data.load()).toBe(page.data.load());

    const { body, toc } = loaded.render({ a: createRelativeLink(loader, page) });
    const html = await renderHtml(body);

    expect(html).toContain('href="/docs/getting-started/install">Install</a>');
    expect(html).toContain('href="/docs/getting-started/configure#options">the options</a>');
    expect(html).toContain('href="https://linear.app/acme/document/secret-z00000000000"');
    expect(html).toContain('src="/api/linear/file?path=org%2Ffile-1%2Fupload-1"');
    expect(html).toContain('Advanced setup');
    expect(html).not.toContain('+++');
    expect(toc).toMatchObject([
      { url: '#overview', depth: 1 },
      { url: '#hidden', depth: 2 },
    ]);
    expect(loaded.structuredData.headings).toEqual([
      { id: 'overview', content: 'Overview' },
      { id: 'hidden', content: 'Hidden' },
    ]);
    expect(loaded.structuredData.contents).toContainEqual({
      heading: 'overview',
      content: 'Advanced setup',
    });
    await expect(page.data.structuredData()).resolves.toBe(loaded.structuredData);

    const install = loader.getPage(['getting-started', 'install'])!;
    const { body: installBody } = (await install.data.load()).render({
      a: createRelativeLink(loader, install),
    });
    expect(await renderHtml(installBody)).toContain('href="/docs/overview">Overview</a>');
  });

  it('renders collapsible sections in a row as one group of accordions', async () => {
    const loader = await dynamicLoader(createSource().source, { baseUrl: '/docs' }).get();
    const { render } = await loader.getPage(['overview'])!.data.load();
    const html = await renderHtml(
      render({
        Accordions: ({ children }) => <section>{children}</section>,
        Accordion: ({ title, children }) => (
          <details>
            <summary>{title}</summary>
            {children}
          </details>
        ),
      }).body,
    );

    expect(html.replaceAll(/<!-- -->|\n/g, '')).toContain(
      '<section><details><summary>Advanced setup</summary><h2 id="hidden">Hidden</h2><p>Collapsed text</p></details><details><summary>Troubleshooting</summary><p>Restart it</p></details></section><p>Last paragraph</p>',
    );
  });

  it('loads files from the file route of the integration', async () => {
    const source = createSource({ fileRoute: '/files' }).source;
    const loader = await dynamicLoader(source, { baseUrl: '/docs' }).get();
    const { render } = await loader.getPage(['overview'])!.data.load();

    const html = await renderHtml(render().body);
    expect(html).toContain('src="/files?path=org%2Ffile-1%2Fupload-1"');
  });
});

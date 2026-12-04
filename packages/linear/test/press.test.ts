import type { ApiRoute, PluginContext } from 'fumadocs-core/framework/plugin';
import { dynamicLoader } from 'fumadocs-core/source/dynamic';
import type { ReactNode } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createLinear } from '../src';
import linearPlugin from '../src/press';
import { createClient, doc } from './fixtures';

const content = `## Setup

See https://linear.app/acme/document/install-b00000000000

![Diagram](https://uploads.linear.app/org/file-1/upload-1)

[spec.pdf](https://uploads.linear.app/org/file-2/upload-2)`;

const documents = [
  doc('a', 'Guide', { content }),
  doc('b', 'Install', { parentDocument: { id: 'a' }, subDocumentSortOrder: 0 }),
];

function createSite(fileRoute?: string) {
  const fixture = createClient(documents, {
    signed: (value) => value.replaceAll(/(upload-\d)/g, '$1?signature=abc'),
  });
  const linear = createLinear({ client: fixture.client, rehypeCodeOptions: false, fileRoute });
  const loader = dynamicLoader(linear.dynamicSource({ filter: {} }), { baseUrl: '/' }).get();
  const plugin = linearPlugin({ linear });
  const ctx: PluginContext = {
    withBase: (pathname) => `/docs${pathname}`,
    getLoader: () => loader,
  };
  return { ...fixture, ctx, plugin, loader };
}

async function renderHtml(node: ReactNode): Promise<string> {
  const stream = await renderToReadableStream(node);
  await stream.allReady;
  return new Response(stream).text();
}

async function getRoute(site: ReturnType<typeof createSite>, path = '/api/linear/file') {
  const routes: ApiRoute[] = [];
  await site.plugin.routes!.call(site.ctx, { createApi: (route) => routes.push(route) });
  expect(routes).toHaveLength(1);
  expect(routes[0].path).toBe(path);
  return routes[0].GET!;
}

describe('linearPlugin', () => {
  it('provides the content of Linear pages', async () => {
    const site = createSite();
    const page = (await site.loader).getPage(['guide'])!;

    const body = await site.plugin.getPageBody!.call(site.ctx, page);
    const html = await renderHtml(body?.node);
    expect(html).toContain('href="/guide/install">Install</a>');
    expect(html).toContain('src="/docs/api/linear/file?path=org%2Ffile-1%2Fupload-1"');
    expect(html).toContain('href="/docs/api/linear/file?path=org%2Ffile-2%2Fupload-2"');

    expect(await site.plugin.getPageText!.call(site.ctx, page)).toBe(content);
    await expect(site.plugin.getPageToc!.call(site.ctx, page)).resolves.toMatchObject([
      { url: '#setup', depth: 2 },
    ]);
    await expect(site.plugin.getPageStructuredData!.call(site.ctx, page)).resolves.toMatchObject({
      headings: [{ id: 'setup', content: 'Setup' }],
    });
    expect(await site.plugin.getPageCreatedAt!.call(site.ctx, page)).toEqual(
      new Date('2026-12-01T00:00:00.000Z'),
    );
    expect(await site.plugin.getPageLastModified!.call(site.ctx, page)).toEqual(
      new Date('2026-12-02T00:00:00.000Z'),
    );
  });

  it('serves files from the file route of the integration', async () => {
    const site = createSite('/files');
    const page = (await site.loader).getPage(['guide'])!;

    const body = await site.plugin.getPageBody!.call(site.ctx, page);
    expect(await renderHtml(body?.node)).toContain(
      'src="/docs/files?path=org%2Ffile-1%2Fupload-1"',
    );
    await getRoute(site, '/files');
  });

  it('redirects to signed URLs of the files of published documents', async () => {
    const site = createSite();
    const GET = await getRoute(site);
    const request = (path: string) =>
      GET(new Request(`https://site.test/docs/api/linear/file?${new URLSearchParams({ path })}`));

    const response = await request('org/file-1/upload-1');
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      'https://uploads.linear.app/org/file-1/upload-1?signature=abc',
    );
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');

    const other = await request('org/file-2/upload-2');
    expect(other.headers.get('Location')).toBe(
      'https://uploads.linear.app/org/file-2/upload-2?signature=abc',
    );

    // the files of a document are signed by one request
    const signing = site.rawRequest.mock.calls.filter(([query]) =>
      query.includes('FumadocsDocument('),
    );
    expect(signing).toEqual([
      [expect.any(String), { id: 'a' }, { 'public-file-urls-expire-in': '3600' }],
    ]);
  });

  it('rejects files no published document shows', async () => {
    const site = createSite();
    const GET = await getRoute(site);

    for (const url of [
      'https://site.test/docs/api/linear/file?path=org%2Fsecret%2Fupload',
      'https://site.test/docs/api/linear/file',
    ]) {
      const response = await GET(new Request(url));
      expect(response.status).toBe(404);
    }
    expect(site.rawRequest.mock.calls.some(([query]) => query.includes('FumadocsDocument('))).toBe(
      false,
    );
  });
});

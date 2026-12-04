import type { LoaderOutput } from 'fumadocs-core/source';
import { uploadUrls } from './markdown';
import { isLinearPageData, type LinearIntegration, type LinearPageData } from './source';

const documentQuery = `query FumadocsDocument($id: String!) {
  document(id: $id) { content }
}`;

// seconds a signed file URL stays valid, they are served until a minute before
const signedFor = 3600;

/**
 * Create a request handler for the files uploaded to Linear, like images.
 *
 * Linear serves files to signed-in users only. The handler reads `?path=<path>` from the request URL, and when a page of
 * the loader shows that file, it redirects to a signed URL of it.
 *
 * ```ts
 * // app/api/linear/file/route.ts
 * export const GET = createLinearFileHandler(linear, getSource);
 * ```
 */
export function createLinearFileHandler(
  linear: LinearIntegration,
  getSource: () => LoaderOutput | Promise<LoaderOutput>,
): (request: Request) => Promise<Response> {
  // the published document of each file path, per loader
  const documentsOf = new WeakMap<LoaderOutput, Map<string, LinearPageData['linear']>>();
  const signed = new Map<
    string,
    { updatedAt: number; expires: number; urls: Promise<Map<string, string>> }
  >();

  function getDocuments(loader: LoaderOutput) {
    let documents = documentsOf.get(loader);
    if (documents) return documents;

    documents = new Map();
    for (const { data } of loader.getPages()) {
      if (!isLinearPageData(data, linear)) continue;
      for (const match of data.linear.content.matchAll(uploadUrls)) {
        documents.set(match[1], data.linear);
      }
    }
    documentsOf.set(loader, documents);
    return documents;
  }

  // one request signs every file of a document, again once the document is updated
  function getSignedUrls(document: LinearPageData['linear']) {
    const updatedAt = document.updatedAt.getTime();
    const cached = signed.get(document.id);
    if (cached && cached.updatedAt === updatedAt && cached.expires > Date.now()) return cached.urls;

    const urls = linear.client.client
      .rawRequest<{ document: { content?: string | null } }, { id: string }>(
        documentQuery,
        { id: document.id },
        { 'public-file-urls-expire-in': String(signedFor) },
      )
      .then(({ data }) => {
        const out = new Map<string, string>();
        for (const match of (data?.document.content ?? '').matchAll(uploadUrls)) {
          out.set(match[1], match[0]);
        }
        return out;
      });
    signed.set(document.id, { updatedAt, expires: Date.now() + (signedFor - 60) * 1000, urls });
    // failed requests, like rate limits, are retried on the next request
    urls.catch(() => signed.delete(document.id));
    return urls;
  }

  return async function handler(request) {
    const path = new URL(request.url).searchParams.get('path');
    const document = path && getDocuments(await getSource()).get(path);
    const url = document && (await getSignedUrls(document)).get(path);
    if (!url) return new Response('Linear file not found', { status: 404 });

    return new Response(null, {
      status: 302,
      headers: {
        'Cache-Control': 'private, no-store',
        Location: url,
      },
    });
  };
}

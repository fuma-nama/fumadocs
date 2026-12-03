import { describe, expect, test, vi } from 'vitest';
import { createBrowserFetcher } from '@/playground/fetcher';
import { pathnameFromRequest } from '@/requests/generators';
import { curl } from '@/requests/generators/curl';
import { defaultAdapters, generateBodyExample } from '@/requests/media/adapter';
import type { ParameterObject, RequestBodyObject } from '@/types';
import { getExampleRequests } from '@/utils/get-example-requests';

describe('getExampleRequests', () => {
  const petId: ParameterObject = {
    name: 'petId',
    in: 'path',
    required: true,
    schema: { type: 'string' },
    examples: {
      cat: { value: 'tom' },
      dog: { value: 'rex' },
      '': { value: 'nemo' },
    },
  };

  const body = (examples: Record<string, { value: unknown }>): RequestBodyObject => ({
    content: {
      'application/json': { schema: { type: 'object' }, examples },
    },
  });

  const requests = (requestBody: RequestBodyObject) =>
    getExampleRequests({
      path: '/pets/{petId}',
      method: 'put',
      requestBody,
      parameters: [petId],
      mediaAdapters: defaultAdapters,
    });

  const pathnames = (requestBody: RequestBodyObject) =>
    requests(requestBody).map((item) => [
      item.id,
      pathnameFromRequest('/pets/{petId}', item.encoded),
    ]);

  test('uses the parameter example with the same key as the request body example', () => {
    expect(pathnames(body({ cat: { value: {} }, dog: { value: {} }, '': { value: {} } }))).toEqual([
      ['cat', '/pets/tom'],
      ['dog', '/pets/rex'],
      ['', '/pets/nemo'],
    ]);
  });

  test('uses the request body example under an empty key', () => {
    const [item] = requests(body({ '': { value: { name: 'nemo' } } }));
    expect(item.data.body).toEqual({ name: 'nemo' });
  });

  test.each([false, 0, '', null])('preserves an explicit JSON body example %j', async (example) => {
    const [item] = requests({
      content: {
        'application/json': {
          schema: { type: ['boolean', 'integer', 'string', 'null'] },
          example,
        },
      },
    });

    const text = JSON.stringify(example);
    expect(item.data.body).toBe(example);
    expect(generateBodyExample(item.encoded, defaultAdapters, { lang: 'js' })).toBe(
      `const body = JSON.stringify(${text})`,
    );
    expect(
      curl.generate(
        { ...item.encoded, url: 'https://example.test/pets/tom' },
        { mediaAdapters: defaultAdapters, custom: undefined },
      ),
    ).toContain(`-d '${text}'`);

    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 204 }));
    const url = 'https://example.test/pets/tom';
    vi.stubGlobal('document', { baseURI: url });
    vi.stubGlobal('fetch', fetch);
    try {
      await createBrowserFetcher(defaultAdapters).fetch(url, item.encoded);
      expect(fetch).toHaveBeenCalledWith(new URL(url), expect.objectContaining({ body: text }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('falls back to the first parameter example without a matching key', () => {
    // an inherited property such as `constructor` is not a parameter example
    expect(pathnames(body({ bird: { value: {} }, constructor: { value: {} } }))).toEqual([
      ['bird', '/pets/tom'],
      ['constructor', '/pets/tom'],
    ]);
  });

  test('request bodies leave out read-only properties for every method', () => {
    for (const method of ['get', 'query', 'post'] as const) {
      const [item] = getExampleRequests({
        path: '/search',
        method,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['id', 'q', 'secret'],
                properties: {
                  id: { type: 'string', readOnly: true },
                  q: { type: 'string' },
                  secret: { type: 'string', writeOnly: true },
                },
              },
            },
          },
        },
        parameters: [],
        mediaAdapters: defaultAdapters,
      });
      expect(Object.keys(item.data.body as object)).toEqual(['q', 'secret']);
    }
  });
});

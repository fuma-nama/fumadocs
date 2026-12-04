import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { generateFiles, generateFilesOnly, type OutputFile } from '@/generate-file';
import { createOpenAPI } from '@/server';
import path from 'node:path';
import { loader } from 'fumadocs-core/source';
import { mergeMetaFiles } from 'shared-api/source';

const cwd = fileURLToPath(new URL('./', import.meta.url));

describe('Generate documents', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('Pet Store (Per Operation)', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          petstore: path.join(cwd, './fixtures/petstore.yaml'),
        },
      }),
      per: 'operation',
    });

    await expect(stringifyOutput(out)).toMatchFileSnapshot('./out/petstore-per-operation.md');
  });

  test('OpenAPI 3.2 QUERY operations', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          query: {
            openapi: '3.2.0',
            info: { title: 'Search', version: '1.0.0' },
            paths: {
              '/search': {
                query: { operationId: 'search', responses: { '200': { description: 'OK' } } },
              },
            },
          },
        },
      }),
      per: 'operation',
    });

    expect(out.map((file) => file.path)).toEqual(['search.mdx']);
    expect(out[0].content).toContain(`"method":"query"`);
  });

  test('path items that are a $ref (Per Operation)', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          refs: {
            openapi: '3.2.0',
            info: { title: 'Pets', version: '1.0.0' },
            paths: {
              '/pets': { $ref: '#/components/pathItems/Pets' },
            },
            components: {
              pathItems: {
                Pets: {
                  get: { operationId: 'listPets', responses: { '200': { description: 'OK' } } },
                },
              },
            },
          },
        },
      }),
      per: 'operation',
    });

    expect(out.map((file) => file.path)).toEqual(['listPets.mdx']);
  });

  test('includeDescription writes the description of tag and file pages to the body', async () => {
    const input = createOpenAPI({
      input: {
        main: {
          openapi: '3.2.0',
          info: { title: 'Pets', version: '1', description: 'The document description.' },
          tags: [{ name: 'pets', description: 'The tag description.' }],
          paths: {
            '/pets': {
              get: {
                tags: ['pets'],
                operationId: 'listPets',
                responses: { '200': { description: 'OK' } },
              },
            },
          },
        },
      },
    });

    for (const [per, description] of [
      ['tag', 'The tag description.'],
      ['file', 'The document description.'],
    ] as const) {
      const [file] = await generateFilesOnly({ input, per, includeDescription: true });
      const body = file.content.slice(file.content.indexOf('\n---', 3));
      expect(body).toContain(`${description}\n\nexport default function Layout`);
    }
  });

  test('Museum (Per Tag)', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          museum: path.join(cwd, './fixtures/museum.yaml'),
        },
      }),
      per: 'tag',
    });

    await expect(stringifyOutput(out)).toMatchFileSnapshot('./out/museum-per-tag.md');
  });

  test('Unkey (Per File)', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          unkey: path.join(cwd, './fixtures/unkey.json'),
        },
      }),
      per: 'file',
    });

    await expect(stringifyOutput(out)).toMatchFileSnapshot('./out/unkey-per-file.md');
  });

  test('Generate Files', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          museum: path.join(cwd, './fixtures/museum.yaml'),
          petstore: path.join(cwd, './fixtures/petstore.yaml'),
        },
      }),
      per: 'file',
    });

    await expect(stringifyOutput(out)).toMatchFileSnapshot('./out/museum+petstore.md');
  });

  test('Generate Files - throws error when no input files found', async () => {
    await expect(
      generateFilesOnly({
        input: createOpenAPI({
          input: [path.join(cwd, './fixtures/non-existent.yaml')],
        }),
        per: 'file',
      }),
    ).rejects.toThrowError();
  });

  test('Generate Files - groupBy tag per operation', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          products: path.join(cwd, './fixtures/products.yaml'),
        },
      }),
      per: 'operation',
      groupBy: 'tag',
      name: {
        algorithm: 'v1',
      },
    });

    await expect(stringifyOutput(out)).toMatchFileSnapshot('./out/products-group-by-tag.md');
  });

  test('Generate Files - groupBy tag with tag hierarchy', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          store: path.join(cwd, './fixtures/tag-hierarchy.yaml'),
        },
      }),
      per: 'operation',
      groupBy: 'tag',
      meta: true,
    });

    expect(warn).toHaveBeenCalledOnce();
    await expect(stringifyOutput(out)).toMatchFileSnapshot('./out/tag-hierarchy.md');
  });

  test('Generate Files - per tag with `x-tagGroups`', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          example: {
            openapi: '3.1.0',
            info: { title: 'Example', version: '1.0.0' },
            tags: [{ name: 'Contexts' }, { name: 'Submissions' }, { name: 'VAT' }],
            'x-tagGroups': [
              { name: 'KSeF', tags: ['Contexts', 'Submissions'] },
              { name: 'Verification', tags: ['VAT'] },
            ],
            paths: {
              '/ksef/contexts': { get: { tags: ['Contexts'], summary: 'List contexts' } },
              '/ksef/submissions': {
                post: { tags: ['Submissions'], summary: 'Submit an invoice' },
              },
              '/vat/{taxId}': { get: { tags: ['VAT'], summary: 'Verify a VAT number' } },
            },
          } as never,
        },
      }),
      per: 'tag',
      meta: true,
    });

    expect(out.map((file) => file.path).sort()).toEqual([
      'ksef/contexts.mdx',
      'ksef/meta.json',
      'ksef/submissions.mdx',
      'meta.json',
      'verification/meta.json',
      'verification/vat.mdx',
    ]);
  });

  test('Generate Files - per tag with tag hierarchy', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          store: {
            openapi: '3.2.0',
            info: { title: 'Store API', version: '1.0.0' },
            tags: [
              { name: 'store', summary: 'Store' },
              { name: 'products', parent: 'store' },
              { name: 'beta', kind: 'badge' },
            ],
            paths: {
              '/store': { get: { operationId: 'getStore', tags: ['store'] } },
              '/products': {
                get: { operationId: 'listProducts', tags: ['products', 'products', 'beta'] },
              },
              '/orders': { get: { operationId: 'listOrders', tags: ['orders'] } },
              '/health': { get: { operationId: 'healthCheck', tags: ['beta'] } },
            },
          },
        },
      }),
      per: 'tag',
      meta: true,
    });
    const content = (file: string) => out.find((item) => item.path === file)?.content ?? '';

    expect(warn).toHaveBeenCalledOnce();
    expect(out.map((file) => file.path).sort()).toEqual([
      'meta.json',
      'orders.mdx',
      'store/meta.json',
      'store/products.mdx',
      'store/store.mdx',
      'unknown.mdx',
    ]);
    expect(JSON.parse(content('meta.json'))).toEqual({ pages: ['store', 'orders', 'unknown'] });
    expect(JSON.parse(content('store/meta.json'))).toEqual({
      title: 'Store',
      pages: ['store', 'products'],
    });
    // listed once, despite the repeated tag
    expect(content('store/products.mdx')).toContain(
      'operations={[{"path":"/products","method":"get"}]}',
    );
  });

  test('Generate Files - with index', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          products: path.join(cwd, './fixtures/products.yaml'),
        },
      }),
      per: 'operation',
      name: {
        algorithm: 'v1',
      },
      index: {
        url: {
          baseUrl: '/docs',
          contentDir: '',
        },
        items: [
          {
            description: 'all available pages',
            path: 'index.mdx',
            only: ['products'],
          },
        ],
      },
    });

    await expect(stringifyOutput(out)).toMatchFileSnapshot('./out/products-with-index.md');
  });

  test('Generate Files - with index of pages in folders', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          store: path.join(cwd, './fixtures/tag-hierarchy.yaml'),
        },
      }),
      per: 'tag',
      index: {
        url: { baseUrl: '/docs', contentDir: '' },
        items: [{ path: 'index' }],
      },
    });

    const index = out.find((file) => file.path === 'index.mdx')?.content;
    expect(index).toContain('<Card href="/docs/store/products" ');
    expect(index).toContain('<Card href="/docs/store/inventory" ');
    expect(index).toContain('<Card href="/docs/unknown" ');
  });

  test('Generate Files - with index resolved against content directory', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          store: path.join(cwd, './fixtures/tag-hierarchy.yaml'),
        },
      }),
      output: './content/docs/api',
      per: 'tag',
      index: {
        url: { baseUrl: '/docs', contentDir: './content/docs' },
        items: [{ path: 'index' }],
      },
    });

    const index = out.find((file) => file.path === 'index.mdx')?.content;
    expect(index).toContain('<Card href="/docs/api/store/products" ');
    expect(index).toContain('<Card href="/docs/api/store/inventory" ');
    expect(index).toContain('<Card href="/docs/api/unknown" ');
  });

  test('Generate Files - with meta', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          products: path.join(cwd, './fixtures/products.yaml'),
        },
      }),
      per: 'operation',
      meta: true,
    });

    await expect(stringifyOutput(out)).toMatchFileSnapshot('./out/products-with-meta.md');
  });

  test('Generate Files - with meta + groupBy', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          products: path.join(cwd, './fixtures/products.yaml'),
        },
      }),
      per: 'operation',
      groupBy: 'tag',
      meta: true,
    });

    await expect(stringifyOutput(out)).toMatchFileSnapshot('./out/products-with-meta+groupby.md');
  });

  test('Generate Files - with imports', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          petstore: path.join(cwd, './fixtures/petstore.yaml'),
        },
      }),
      per: 'file',
      imports: [
        { names: ['API_BASE_URL'], from: '@/constants' },
        { names: ['Foo', 'Bar'], from: '@/components' },
      ],
    });

    expect(out.length).toBeGreaterThan(0);
    for (const file of out) {
      // each import is a single line, in the order they were given
      expect(file.content).toContain(
        'import { API_BASE_URL } from "@/constants";\nimport { Foo, Bar } from "@/components";',
      );
    }
  });

  test('Generate Files - with empty imports', async () => {
    const options = {
      input: createOpenAPI({
        input: {
          petstore: path.join(cwd, './fixtures/petstore.yaml'),
        },
      }),
      per: 'file',
    } as const;

    const withEmpty = await generateFilesOnly({ ...options, imports: [] });
    const without = await generateFilesOnly(options);

    expect(withEmpty).toEqual(without);
  });

  test('Generate Files - JSX attributes keep quotes and backslashes', async () => {
    const out = await generateFilesOnly({
      input: createOpenAPI({
        input: {
          'C:\\docs\\api.yaml': {
            openapi: '3.2.0',
            info: { title: 'API', version: '1.0.0' },
            paths: {
              '/light': {
                get: {
                  operationId: 'light',
                  summary: 'The "Light" route',
                  description: 'Say "hi"',
                },
              },
            },
          },
        },
      }),
      index: {
        url: { baseUrl: '/docs', contentDir: '' },
        items: [{ path: 'index' }],
      },
    });

    expect(out.find((file) => file.path === 'light.mdx')?.content).toContain(
      '<OpenAPIPage document="C:\\docs\\api.yaml" ',
    );
    expect(out.find((file) => file.path === 'index.mdx')?.content).toContain(
      '<Card href="/docs/light" title={"The \\"Light\\" route"} description={"Say \\"hi\\""} />',
    );
  });

  test('Generate Files - watch the input files', async () => {
    const file = path.join(cwd, './fixtures/petstore.yaml');
    const watch = vi.fn(() => ({ on() {} }));
    vi.doMock('chokidar', () => ({ watch }));
    vi.spyOn(console, 'log').mockImplementation(() => {});

    await generateFiles({
      input: createOpenAPI({
        input: {
          petstore: file,
          inline: { openapi: '3.2.0', info: { title: 'Inline', version: '1.0.0' } },
        },
      }),
      output: '',
      watch: true,
      // nothing to write
      beforeWrite(files) {
        files.length = 0;
      },
    });

    expect(watch).toHaveBeenCalledWith([file], { ignoreInitial: true });
  });
});

function stringifyOutput(output: OutputFile[]) {
  output.sort((a, b) => a.path.localeCompare(b.path));

  const lines: string[] = [];
  for (const file of output) {
    const lang = path.extname(file.path).slice(1);
    lines.push(`\`\`\`${lang} title="${file.path}"\n${file.content}\n\`\`\``);
  }
  return lines.join('\n\n');
}

test.each(['dot', 'dir'] as const)('static source in every language, %s parser', async (parser) => {
  const source = await createOpenAPI({
    input: { museum: path.join(cwd, './fixtures/museum.yaml') },
  }).staticSource({ per: 'tag', meta: true, baseDir: 'api' });

  const { pageTree } = loader(source, {
    baseUrl: '/docs',
    i18n: { languages: ['en', 'de'], defaultLanguage: 'en', fallbackLanguage: null, parser },
  });
  // pages and `meta.json` are shared without fallback
  expect(pageTree.de.children[0]).toMatchObject({
    children: [{ name: 'Operations' }, { name: 'Events' }, { name: 'Tickets' }],
  });
});

function twoSchemas() {
  const schema = (title: string, operationId: string) =>
    ({
      openapi: '3.1.0',
      info: { title, version: '1.0.0' },
      paths: { [`/${operationId}`]: { get: { operationId } } },
    }) as never;

  return createOpenAPI({
    input: { users: schema('Users', 'listUsers'), billing: schema('Billing', 'listInvoices') },
  });
}

test('generates one `meta.json` for multiple schemas', async () => {
  const out = await generateFilesOnly({ input: twoSchemas(), meta: true });
  const metas = out.filter((file) => file.path === 'meta.json');

  expect(metas).toHaveLength(1);
  expect(JSON.parse(metas[0].content)).toEqual({ pages: ['listUsers', 'listInvoices'] });
});

test('static source lists pages of multiple schemas in `meta.json`', async () => {
  const { files } = await twoSchemas().staticSource({ meta: true });
  const metas = files.filter((file) => file.type === 'meta');

  expect(metas).toHaveLength(1);
  expect(metas[0].data).toEqual({ pages: ['listUsers', 'listInvoices'] });
});

test('keeps separators when merging `meta.json`', () => {
  const meta = (pages: string[]) => ({ type: 'meta', path: 'meta.json', data: { pages } });

  expect(
    mergeMetaFiles([meta(['---Shop---', '...shop']), meta(['---Shop---', '...cart'])])[0].data,
  ).toEqual({ pages: ['---Shop---', '...shop', '---Shop---', '...cart'] });
});

test('refuses documents not listed in input', async () => {
  const server = createOpenAPI({ input: [path.join(cwd, './fixtures/petstore.yaml')] });

  await expect(server.getSchema(path.join(cwd, './fixtures/museum.yaml'))).rejects.toThrow(
    'is not listed in "input"',
  );
  await expect(server.getSchema('constructor')).rejects.toThrow('is not listed in "input"');
});

test('leaves documents out of page props with `includeDocument: false`', async () => {
  const input = { museum: path.join(cwd, './fixtures/museum.yaml') };
  const server = createOpenAPI({ input, proxyUrl: '/api/proxy', includeDocument: false });
  const page = (await server.staticSource()).files.find((item) => item.type === 'page')!;
  const generated = { data: { _openapi: { preload: ['museum'] } } } as never;

  expect(page.data.getOpenAPIPageProps().payload).toStrictEqual({ proxyUrl: '/api/proxy' });
  expect((await server.preloadOpenAPIPage(generated)).preloaded.docs).toEqual({});
});

test('OAuth handler sends users back to the page that started the flow', async () => {
  const handler = createOpenAPI().createOAuthHandler();
  const page = handler(new Request('https://docs.example.com/api/oauth?code=abc'));
  expect(page.headers.get('content-type')).toBe('text/html');
  expect(page.headers.get('referrer-policy')).toBe('no-referrer');
  expect(await page.text()).toBe(
    '<meta name="referrer" content="no-referrer"><script src="?script"></script>',
  );

  expect(
    handler(new Request('https://docs.example.com/api/oauth?script')).headers.get('content-type'),
  ).toBe('text/javascript');
  // Next.js passes `?script` as `?script=`
  const res = handler(new Request('https://docs.example.com/api/oauth?script='));
  expect(res.headers.get('content-type')).toBe('text/javascript');
  const script = new Function('sessionStorage', 'location', await res.text());
  const run = (page: string | null) => {
    const stored = new Map<string, string>();
    const location = {
      href: 'https://docs.example.com/api/oauth?code=abc#x',
      origin: 'https://docs.example.com',
      replace: vi.fn(),
    };
    script({ getItem: () => page, setItem: stored.set.bind(stored) }, location);
    return { replaced: location.replace.mock.calls, stored: Object.fromEntries(stored) };
  };

  // the answer is handed over in `sessionStorage`, not the address of the page
  expect(run('/docs/a')).toEqual({
    replaced: [['https://docs.example.com/docs/a']],
    stored: { 'fumadocs-openapi-oauth-returned': 'https://docs.example.com/api/oauth?code=abc#x' },
  });
  // stays on the site, even for a path that looks like a protocol-relative URL
  expect(run('//evil.example').replaced).toEqual([['https://docs.example.com//evil.example']]);
  expect(run(null)).toEqual({ replaced: [], stored: {} });
});

test('inline OAuth handler responds without reading the request', async () => {
  const handler = createOpenAPI().createOAuthHandler({ inline: true });
  // throws if the handler reads the request
  const page = handler(undefined as never);
  expect(page.headers.get('content-type')).toBe('text/html');
  const html = await page.text();
  expect(html).toMatch(/^<meta name="referrer" content="no-referrer"><script>const page = /);
  expect(html).toContain('location.replace(');
});

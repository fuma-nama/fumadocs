import { fileURLToPath } from 'node:url';
import { renderToString } from 'react-dom/server';
import { prerender } from 'react-dom/static';
import { expect, test, vi } from 'vitest';
import { loadDocument } from '@/utils/document/load';
import { createOpenAPIRenderer } from '@/index.browser';
import type { CreateOpenAPIRendererOptions } from '@/utils/create-page';
import type { PageOperationProps } from '@/operation';
import { Operation } from '@/ui/operation';
import {
  type ExampleRequest,
  type OperationInfo,
  OperationProvider,
  type ResponseTab,
  useCodeUsage,
  useExampleRequests,
  useOperation,
  useResponseExamples,
} from '@/operation';
import { stringify } from '@fumadocs/json-schema';
import { DataEngine } from '@fumari/stf';
import { useAuthFields, usePlaygroundAuth } from '@/playground/auth';
import { createCodeUsageGeneratorRegistry } from '@/requests/generators';
import { registerDefault } from '@/requests/generators/all';
import type {
  Document,
  HttpMethods,
  MediaTypeObject,
  OperationObject,
  PathItemObject,
} from '@/types';

const museum = fileURLToPath(new URL('./fixtures/museum.yaml', import.meta.url));
const components = {
  SchemaUI: () => null,
  Markdown: () => null,
  CodeBlock: () => null,
  Heading: () => null,
};

async function render(
  path: string,
  method: HttpMethods,
  Harness: () => null,
  extend?: (item: { operation: OperationObject; pathItem: PathItemObject }) => {
    operation: OperationObject;
    pathItem: PathItemObject;
  },
  options?: Partial<CreateOpenAPIRendererOptions>,
) {
  const { bundled } = await loadDocument(museum);
  const OpenAPIPage = createOpenAPIRenderer({
    ...options,
    codeUsages: registerDefault(createCodeUsageGeneratorRegistry()),
    components: {
      ...components,
      Operation: (props) => (
        <OperationProvider {...props} {...(extend ? extend(props) : null)}>
          <Harness />
        </OperationProvider>
      ),
    },
  });

  renderToString(
    <OpenAPIPage payload={{ bundled: bundled as Document }} operations={[{ path, method }]} />,
  );
}

async function readOperation(path: string, method: HttpMethods) {
  let result: {
    operation: OperationInfo;
    examples: ExampleRequest[];
    selected: string | undefined;
    codeUsages: string[];
    tabs: ResponseTab[];
    curl?: string;
  };

  await render(path, method, function Harness() {
    const { items, selected } = useExampleRequests();
    result = {
      operation: useOperation(),
      examples: items,
      selected,
      codeUsages: Array.from(useOperation().codeUsages.map().keys()),
      tabs: useResponseExamples(),
      curl: useCodeUsage('curl'),
    };
    return null;
  });

  return result!;
}

test('derives the operation view model', async () => {
  const { operation, examples, selected, codeUsages, tabs, curl } = await readOperation(
    '/special-events',
    'post',
  );

  expect(operation.title).toBe('Create special events');
  expect(operation.requestBody).toMatchObject({ required: true });
  expect(Object.keys(operation.requestBody!.content)).toEqual(['application/json']);
  expect(operation.parameters).toEqual([]);
  // document-level security applies when the operation defines none
  expect(operation.security).toEqual([
    [{ key: 'MuseumPlaceholderAuth', scopes: [], scheme: { type: 'http', scheme: 'basic' } }],
  ]);
  expect(operation.responses.map((res) => res.status)).toEqual(['200', '400', '404']);
  expect(operation.callbacks).toEqual([]);
  expect(examples.map((item) => [item.id, item.pathname])).toEqual([
    ['default_example', '/special-events'],
    ['secondary_example', '/special-events'],
  ]);
  expect(selected).toBe('default_example');
  expect(codeUsages).toContain('curl');

  expect(tabs.map((tab) => [tab.code, tab.mediaType, tab.examples?.length])).toEqual([
    ['200', 'application/json', 1],
    ['400', null, undefined],
    ['404', null, undefined],
  ]);
  expect(curl).toContain('https://api.fake-museum-example.com/v1/special-events');
});

test('groups parameters by location', async () => {
  const { operation, examples } = await readOperation('/special-events/{eventId}', 'get');

  expect(operation.parameters.map(({ in: location, items }) => [location, items.length])).toEqual([
    ['path', 1],
  ]);
  expect(operation.requestBody).toBeUndefined();
  expect(examples[0].pathname).toMatch(/^\/special-events\/[^{]/);
});

test('operation parameters override the path item', async () => {
  let info: OperationInfo;

  await render(
    '/museum-hours',
    'get',
    function Harness() {
      info = useOperation();
      return null;
    },
    ({ operation, pathItem }) => ({
      operation: { ...operation, parameters: [{ name: 'page', in: 'query', description: 'op' }] },
      pathItem: {
        ...pathItem,
        parameters: [
          { name: 'page', in: 'query', description: 'path' },
          { name: 'page', in: 'header' },
        ],
      },
    }),
  );

  expect(info!.parameters).toEqual([
    { in: 'query', items: [{ name: 'page', in: 'query', description: 'op' }] },
    { in: 'header', items: [{ name: 'page', in: 'header' }] },
  ]);
});

test('keeps falsy response examples', async () => {
  let tabs: ResponseTab[] = [];

  await render(
    '/museum-hours',
    'get',
    function Harness() {
      tabs = useResponseExamples();
      return null;
    },
    ({ operation, pathItem }) => ({
      operation: {
        ...operation,
        responses: {
          '200': { description: 'ok', content: { 'application/json': { example: 0 } } },
        },
      },
      pathItem,
    }),
  );

  expect(tabs[0].examples?.[0].sample).toBe(0);
});

test('skips response examples without a value, keeps null', async () => {
  let tabs: ResponseTab[] = [];

  await render(
    '/museum-hours',
    'get',
    function Harness() {
      tabs = useResponseExamples();
      return null;
    },
    ({ operation, pathItem }) => ({
      operation: {
        ...operation,
        responses: {
          '200': {
            description: 'ok',
            content: {
              'application/json': {
                schema: { type: 'object' },
                examples: {
                  Default: {},
                  Populated: { value: { id: '1' } },
                  Data: { dataValue: { id: '2' } },
                  Null: { dataValue: null },
                },
              },
            },
          },
        },
      },
      pathItem,
    }),
  );

  expect(tabs[0].examples?.map((example) => example.sample)).toEqual([
    { id: '1' },
    { id: '2' },
    null,
  ]);
});

test('generated response examples leave out writeOnly properties, like the response schema', async () => {
  let tabs: ResponseTab[] = [];

  await render(
    '/museum-hours',
    'get',
    function Harness() {
      tabs = useResponseExamples();
      return null;
    },
    ({ operation, pathItem }) => ({
      operation: {
        ...operation,
        responses: {
          '200': {
            description: 'ok',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['id', 'email', 'password'],
                  properties: {
                    id: { type: 'string', readOnly: true },
                    email: { type: 'string' },
                    password: { type: 'string', writeOnly: true },
                  },
                },
              },
            },
          },
        },
      },
      pathItem,
    }),
  );

  expect(Object.keys(tabs[0].examples?.[0].sample as object)).toEqual(['id', 'email']);
});

test('the content of a media type with only `itemSchema` is the array of its items', async () => {
  const itemSchema: MediaTypeObject['itemSchema'] = {
    type: 'object',
    required: ['event', 'data'],
    properties: { event: { const: 'tick' }, data: { type: 'string' } },
  };
  let info: OperationInfo;
  let tabs: ResponseTab[] = [];
  let curl: string | undefined;

  await render(
    '/special-events',
    'post',
    function Harness() {
      info = useOperation();
      tabs = useResponseExamples();
      curl = useCodeUsage('curl');
      return null;
    },
    ({ operation, pathItem }) => ({
      operation: {
        ...operation,
        requestBody: { content: { 'application/x-ndjson': { itemSchema } } },
        responses: {
          '200': { description: 'ok', content: { 'text/event-stream': { itemSchema } } },
        },
      },
      pathItem,
    }),
  );

  expect(info!.requestBody!.content['application/x-ndjson'].schema).toEqual({
    type: 'array',
    items: itemSchema,
  });
  expect(tabs[0].examples?.[0].sample).toEqual([{ event: 'tick', data: 'string' }]);
  // NDJSON bodies send one item per line
  expect(curl).toContain('{"event":"tick","data":"string"}');
});

test('renders request bodies of unsupported media types', async () => {
  let info: OperationInfo;
  let curl: string | undefined;

  await render(
    '/special-events',
    'post',
    function Harness() {
      info = useOperation();
      curl = useCodeUsage('curl');
      return null;
    },
    ({ operation, pathItem }) => ({
      operation: {
        ...operation,
        requestBody: {
          content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
        },
      },
      pathItem,
    }),
  );

  expect(Object.keys(info!.requestBody!.content)).toEqual(['application/pdf']);
  expect(curl).not.toContain('-d');
});

test('generates inline code samples', async () => {
  let code: string | undefined;

  await render(
    '/museum-hours',
    'get',
    function Harness() {
      code = useCodeUsage('sdk');
      return null;
    },
    ({ operation, pathItem }) => ({
      operation: {
        ...operation,
        'x-codeSamples': [{ lang: 'js', id: 'sdk', source: 'client.getMuseumHours()' }],
      },
      pathItem,
    }),
  );

  expect(code).toBe('client.getMuseumHours()');
});

test('generates inline code samples from functions', async () => {
  let code: string | undefined;

  await render(
    '/museum-hours',
    'get',
    function Harness() {
      code = useCodeUsage('sdk');
      return null;
    },
    ({ operation, pathItem }) => ({
      operation: {
        ...operation,
        'x-codeSamples': [
          { lang: 'js', id: 'sdk', source: (data) => `client.get(${JSON.stringify(data.url)})` },
        ],
      },
      pathItem,
    }),
  );

  expect(code).toMatch(/^client\.get\(".+\/museum-hours.*"\)$/);
});

test('renders the operations and webhooks of a page', async () => {
  const { bundled } = await loadDocument(museum);
  const doc = {
    ...(bundled as Document),
    webhooks: { newExhibition: { post: { summary: 'New exhibition' } } },
  };
  const rendered: string[] = [];

  const OpenAPIPage = createOpenAPIRenderer({
    components: {
      ...components,
      Operation({ type, path, method, operation, showTitle }: PageOperationProps) {
        rendered.push(`${type} ${method} ${path} ${operation.summary} ${showTitle}`);
        return null;
      },
    },
  });

  renderToString(
    <OpenAPIPage
      payload={{ bundled: doc }}
      showTitle
      operations={[{ path: '/museum-hours', method: 'get' }]}
      webhooks={[{ name: 'newExhibition', method: 'post' }]}
    />,
  );

  expect(rendered).toEqual([
    'operation get /museum-hours Get museum hours true',
    'webhook post /newExhibition New exhibition true',
  ]);
});

test('loads documents left out of page props', async () => {
  const { bundled } = await loadDocument(museum);
  const load = vi.fn(async () => bundled as Document);
  const Operation = ({ operation }: PageOperationProps) => <h2>{operation.summary}</h2>;
  const OpenAPIPage = createOpenAPIRenderer({
    components: { ...components, Operation },
    loadDocument: load,
  });
  const operations = [{ path: '/museum-hours', method: 'get' as const }];
  const { prelude } = await prerender(
    <OpenAPIPage document="museum" payload={{}} operations={operations} />,
  );

  expect(await new Response(prelude).text()).toContain('<h2>Get museum hours</h2>');
  expect(load).toHaveBeenCalledExactlyOnceWith('museum');
  expect(() => renderToString(<OpenAPIPage payload={{}} />)).toThrow('pass `loadDocument`');
});

test('encodes auth fields with their providers', async () => {
  const engine = new DataEngine();
  const result: unknown[] = [];

  await render('/museum-hours', 'get', () => {
    const { operation } = useOperation();
    const page = usePlaygroundAuth().stf.dataEngine;
    const builtin = useAuthFields(engine, { operation });
    const custom = useAuthFields(engine, {
      operation,
      providers: [
        {
          on: 'MuseumPlaceholderAuth',
          onRequest(data, value) {
            data.header['X-Token'] = value;
          },
        },
      ],
    });

    page.update(['auth', 'MuseumPlaceholderAuth'], { username: 'a', password: 'b' });
    result.push(
      builtin.fields[0].fieldName,
      custom.fields[0].defaultValue,
      builtin.mapValues({ header: {} }),
    );
    page.update(['auth', 'MuseumPlaceholderAuth'], 'token');
    result.push(custom.mapValues({ header: {} }));
    return null;
  });

  expect(result).toEqual([
    ['auth', 'MuseumPlaceholderAuth'],
    { username: '', password: '' },
    { header: { Authorization: `Basic ${btoa('a:b')}` } },
    { header: { 'X-Token': 'token' } },
  ]);
});

test('example requests start with the auth of playgrounds', async () => {
  let curl: string | undefined;
  let header: unknown;

  await render(
    '/museum-hours',
    'get',
    () => {
      curl = useCodeUsage('curl');
      header = useExampleRequests().items[0].data.header;
      return null;
    },
    undefined,
    {
      playground: {
        authProviders: [
          {
            on: 'MuseumPlaceholderAuth',
            onRequest(data) {
              data.header['X-API-Key'] = 'YOUR-API-KEY';
            },
          },
        ],
      },
    },
  );

  expect(curl).toContain(`-H 'X-API-Key: YOUR-API-KEY'`);
  // the form of playgrounds starts without it
  expect(header).toEqual({});
});

test('operations of methods `fetch()` forbids have no playground', () => {
  const OpenAPIPage = createOpenAPIRenderer({
    components: { ...components, Operation },
    playground: { render: ({ method }) => <i>{`playground ${method}`}</i> },
  });
  const bundled: Document = {
    openapi: '3.2.0',
    info: { title: 'Trace', version: '1.0.0' },
    paths: {
      '/products': {
        query: { responses: {} },
        trace: { responses: {} },
      },
    },
  };
  const html = renderToString(
    <OpenAPIPage
      payload={{ bundled }}
      operations={[
        { path: '/products', method: 'query' },
        { path: '/products', method: 'trace' },
      ]}
    />,
  );

  expect(html).toContain('playground query');
  expect(html).not.toContain('playground trace');
});

test('lists parameters described with `content`', () => {
  const names: string[] = [];
  const OpenAPIPage = createOpenAPIRenderer({
    components: {
      ...components,
      Operation,
      SchemaUI: ({ client }: { client?: { name?: string } }) => {
        if (client?.name) names.push(client.name);
        return null;
      },
    },
  });
  const bundled: Document = {
    openapi: '3.2.0',
    info: { title: 'Search', version: '1.0.0' },
    paths: {
      '/products': {
        get: {
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
            {
              name: 'filter',
              in: 'query',
              required: true,
              content: { 'application/json': { schema: { type: 'object' } } },
            },
          ],
          responses: {},
        },
      },
    },
  };
  renderToString(
    <OpenAPIPage payload={{ bundled }} operations={[{ path: '/products', method: 'get' }]} />,
  );

  expect(names).toEqual(['limit', 'filter']);
});

test('keeps the files of request bodies', async () => {
  const { bundled } = await loadDocument({
    openapi: '3.0.0',
    info: { title: 'Files', version: '1.0.0' },
    paths: {
      '/form': {
        post: {
          requestBody: {
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['file'],
                  properties: { file: { type: 'string', format: 'binary' } },
                },
              },
            },
          },
        },
      },
      '/raw': {
        post: {
          requestBody: {
            content: {
              'application/octet-stream': { schema: { type: 'string', format: 'binary' } },
            },
          },
        },
      },
    },
  } as never);
  const curl: Record<string, string | undefined> = {};
  const types: Record<string, string> = {};
  const OpenAPIPage = createOpenAPIRenderer({
    codeUsages: registerDefault(createCodeUsageGeneratorRegistry()),
    components: {
      ...components,
      Operation: (props) => (
        <OperationProvider {...props}>
          <Harness />
        </OperationProvider>
      ),
    },
  });
  function Harness() {
    const { path, requestBody } = useOperation();
    curl[path] = useCodeUsage('curl');
    types[path] = stringify(Object.values(requestBody!.content)[0].schema!);
    return null;
  }

  renderToString(
    <OpenAPIPage
      payload={{ bundled }}
      operations={[
        { path: '/form', method: 'post' },
        { path: '/raw', method: 'post' },
      ]}
    />,
  );

  expect(curl['/form']).toContain("--form-string 'file=string'");
  expect(types['/raw']).toBe('file');
});

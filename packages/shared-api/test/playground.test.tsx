import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import type { GenerateSchemaUIOptions } from '@fumadocs/json-schema/react';
import { createMagicProxy } from '@scalar/json-magic/magic-proxy';
import { SchemaProvider } from '@/components/playground/schema';
import { FieldRows } from '@/components/playground/fields';
import { StfProvider, useStf } from '@fumari/stf';

test('renders playground fields of circular schemas', () => {
  const bundled = {
    openapi: '3.1.0',
    components: {
      schemas: {
        Planet: {
          type: 'object',
          required: ['name'],
          properties: {
            name: { type: 'string' },
            // union types trigger schema validation in `useFieldInfo`
            description: { type: ['string', 'null'] },
            satellites: {
              type: 'array',
              items: { $ref: '#/components/schemas/Satellite' },
            },
          },
        },
        Satellite: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            planet: { $ref: '#/components/schemas/Planet' },
          },
        },
      },
    },
  };
  const doc = createMagicProxy(bundled) as never as typeof bundled;

  function Harness() {
    const stf = useStf({ defaultValues: { body: { name: 'Mars' } } });

    return h(
      StfProvider,
      { value: stf, children: null },
      h(
        SchemaProvider,
        {
          docRoot: doc as never,
          writeOnly: true,
          readOnly: false,
          children: null,
        },
        h(FieldRows, {
          entry: {
            fieldName: ['body'],
            name: 'body',
            schema: doc.components.schemas.Planet as never,
          },
          onNavigate() {},
        }),
      ),
    );
  }

  const html = renderToString(h(Harness));
  expect(html).toContain('satellites');
  expect(html).not.toContain('$ref-value');
});

test('renders a union of const members as one select labelled by their titles', () => {
  const schema = {
    type: 'object',
    properties: {
      project: {
        type: 'string',
        oneOf: [
          { const: 'prj_1', title: 'Docs Site' },
          { const: 'prj_2', title: 'Mobile App' },
        ],
      },
    },
  };

  function Harness() {
    const stf = useStf({ defaultValues: { body: { project: 'prj_2' } } });

    return h(
      StfProvider,
      { value: stf, children: null },
      h(
        SchemaProvider,
        { docRoot: {} as never, writeOnly: true, readOnly: false, children: null },
        h(FieldRows, {
          entry: { fieldName: ['body'], name: 'body', schema: schema as never },
          onNavigate() {},
        }),
      ),
    );
  }

  const html = renderToString(h(Harness));
  expect(html).not.toContain('aria-label="Type"');
  expect(html).toMatch(/id="_body\._project"[^>]*>(?:<span[^>]*>)+Mobile App</);
});

test('renders a union of const members and string as an input suggesting their titles', () => {
  const schema = {
    type: 'object',
    properties: {
      project: {
        type: 'string',
        anyOf: [
          { const: 'prj_1', title: 'Docs Site' },
          { const: 'prj_2', title: 'Mobile App' },
          { type: 'string' },
        ],
      },
    },
  };

  function Harness() {
    const stf = useStf({ defaultValues: { body: { project: 'prj_typed' } } });

    return h(
      StfProvider,
      { value: stf, children: null },
      h(
        SchemaProvider,
        { docRoot: {} as never, writeOnly: true, readOnly: false, children: null },
        h(FieldRows, {
          entry: { fieldName: ['body'], name: 'body', schema: schema as never },
          onNavigate() {},
        }),
      ),
    );
  }

  const html = renderToString(h(Harness));
  expect(html).not.toContain('aria-label="Type"');
  expect(html).toMatch(/<input[^>]*id="_body\._project"[^>]*>/);
  const input = html.match(/<input[^>]*id="_body\._project"[^>]*>/)?.[0];
  expect(input).toContain('role="combobox"');
  expect(input).toContain('value="prj_typed"');
});

test('applies `transform` to the popover of fields', () => {
  const schema = {
    type: 'object',
    properties: { age: { type: 'integer', minimum: 0, maximum: 18 } },
  };

  function Harness({ transform }: Pick<GenerateSchemaUIOptions, 'transform'>) {
    const stf = useStf({ defaultValues: { body: { age: 1 } } });

    return h(
      StfProvider,
      { value: stf, children: null },
      h(
        SchemaProvider,
        { docRoot: {} as never, writeOnly: true, readOnly: false, transform, children: null },
        h(FieldRows, {
          entry: { fieldName: ['body'], name: 'body', schema: schema as never },
          onNavigate() {},
        }),
      ),
    );
  }

  const trigger = 'aria-haspopup="dialog"';
  expect(renderToString(h(Harness))).toContain(trigger);

  const transform = vi.fn<NonNullable<GenerateSchemaUIOptions['transform']>>((data) => ({
    ...data,
    infoTags: [],
  }));
  expect(renderToString(h(Harness, { transform }))).not.toContain(trigger);
  const [data, ctx] = transform.mock.calls[0];
  expect(data.infoTags).toMatchObject([{ id: 'range', value: '0 <= value <= 18' }]);
  expect(ctx.schema).toMatchObject({ minimum: 0, maximum: 18 });
});

test('renders a file input for raw binary of OpenAPI 3.1', () => {
  const schema = {
    type: 'object',
    required: ['file'],
    properties: { file: { contentMediaType: 'application/octet-stream' } },
  };

  function Harness({ allowFiles }: { allowFiles?: boolean }) {
    const stf = useStf({ defaultValues: { body: { file: 'string' } } });

    return h(
      StfProvider,
      { value: stf, children: null },
      h(
        SchemaProvider,
        { docRoot: {} as never, writeOnly: true, readOnly: false, allowFiles, children: null },
        h(FieldRows, {
          entry: { fieldName: ['body'], name: 'body', schema: schema as never },
          onNavigate() {},
        }),
      ),
    );
  }

  expect(renderToString(h(Harness))).toContain('type="file"');
  // like in a JSON body
  const text = renderToString(h(Harness, { allowFiles: false }));
  expect(text).not.toContain('type="file"');
  expect(text).toContain('type="text"');
});

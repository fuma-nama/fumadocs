import { generateSchemaUI, type SchemaData, type SchemaUIGeneratedData } from '@/react';
import { createMagicProxy } from '@scalar/json-magic/magic-proxy';
import { mergeAllOf, stringify } from '@/index';
import { expect, test } from 'vitest';
import { fromSchema } from './utils';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const cwd = fileURLToPath(new URL('./', import.meta.url));

/** generate the schemas reachable from the root */
function readAll({ $root, refs }: SchemaUIGeneratedData) {
  const out: Record<string, SchemaData> = {};
  const queue = [$root];
  for (const id of queue) {
    if (id in out) continue;
    const data = (out[id] = refs[id]);
    if (data.type === 'object') for (const prop of data.props) queue.push(prop.$type);
    else if (data.type === 'array') queue.push(data.item.$type);
    else if (data.type !== 'primitive') for (const item of data.items) queue.push(item.$type);
  }
  return { $root, refs: out };
}

test('double-oneOf in allOf does not crash', async () => {
  const parsed = await fromSchema(path.join(cwd, './fixtures/double-oneof.yaml'));

  const out = generateSchemaUI({
    root: (parsed.dereferenced as any).components!.schemas!.CreateItem,
    renderMarkdown(md) {
      return md;
    },
    renderCodeblock() {
      return null;
    },
  });

  // Should produce a cross-product of 4 oneOf variants, not crash
  expect(readAll(out).refs).toBeDefined();
});

test('test', async () => {
  const parsed = await fromSchema(path.join(cwd, './fixtures/unkey.json'));

  const out = generateSchemaUI({
    root: (parsed.dereferenced as any).components!.schemas!.V1KeysVerifyKeyResponse,
    renderMarkdown(md) {
      return md;
    },
    renderCodeblock() {
      return null;
    },
  });

  expect(readAll(out)).toMatchInlineSnapshot(`
    {
      "$root": "__root",
      "refs": {
        "__root": {
          "aliasName": "object",
          "deprecated": undefined,
          "description": undefined,
          "infoTags": [],
          "props": [
            {
              "$type": "__root#0",
              "name": "keyId",
              "required": false,
            },
            {
              "$type": "__root#1",
              "name": "valid",
              "required": true,
            },
            {
              "$type": "__root#2",
              "name": "name",
              "required": false,
            },
            {
              "$type": "__root#3",
              "name": "ownerId",
              "required": false,
            },
            {
              "$type": "__root#4",
              "name": "meta",
              "required": false,
            },
            {
              "$type": "__root#5",
              "name": "expires",
              "required": false,
            },
            {
              "$type": "__root#6",
              "name": "ratelimit",
              "required": false,
            },
            {
              "$type": "__root#7",
              "name": "remaining",
              "required": false,
            },
            {
              "$type": "__root#8",
              "name": "code",
              "required": false,
            },
            {
              "$type": "__root#9",
              "name": "enabled",
              "required": false,
            },
          ],
          "type": "object",
          "typeName": "object",
        },
        "__root#0": {
          "aliasName": "string",
          "deprecated": undefined,
          "description": "The id of the key",
          "infoTags": [],
          "primitive": "string",
          "type": "primitive",
          "typeName": "string",
        },
        "__root#1": {
          "aliasName": "boolean",
          "deprecated": undefined,
          "description": "Whether the key is valid or not.
    A key could be invalid for a number of reasons, for example if it has expired, has no more verifications left or if it has been deleted.",
          "infoTags": [],
          "primitive": "boolean",
          "type": "primitive",
          "typeName": "boolean",
        },
        "__root#2": {
          "aliasName": "string",
          "deprecated": undefined,
          "description": "The name of the key, give keys a name to easily identify their purpose",
          "infoTags": [],
          "primitive": "string",
          "type": "primitive",
          "typeName": "string",
        },
        "__root#3": {
          "aliasName": "string",
          "deprecated": undefined,
          "description": "The id of the tenant associated with this key. Use whatever reference you have in your system to identify the tenant. When verifying the key, we will send this field back to you, so you know who is accessing your API.",
          "infoTags": [],
          "primitive": "string",
          "type": "primitive",
          "typeName": "string",
        },
        "__root#4": {
          "aliasName": "object",
          "deprecated": undefined,
          "description": "Any additional metadata you want to store with the key",
          "infoTags": [],
          "props": [
            {
              "$type": "__root#4#*",
              "name": "[key: string]",
              "required": false,
            },
          ],
          "type": "object",
          "typeName": "object",
        },
        "__root#4#*": {
          "aliasName": "unknown",
          "deprecated": undefined,
          "description": undefined,
          "infoTags": [],
          "primitive": undefined,
          "type": "primitive",
          "typeName": "unknown",
        },
        "__root#5": {
          "aliasName": "number",
          "deprecated": undefined,
          "description": "The unix timestamp in milliseconds when the key will expire. If this field is null or undefined, the key is not expiring.",
          "infoTags": [],
          "primitive": "number",
          "type": "primitive",
          "typeName": "number",
        },
        "__root#6": {
          "aliasName": "object",
          "deprecated": undefined,
          "description": "The ratelimit configuration for this key. If this field is null or undefined, the key has no ratelimit.",
          "infoTags": [],
          "props": [
            {
              "$type": "__root#6#0",
              "name": "limit",
              "required": true,
            },
            {
              "$type": "__root#6#1",
              "name": "remaining",
              "required": true,
            },
            {
              "$type": "__root#6#2",
              "name": "reset",
              "required": true,
            },
          ],
          "type": "object",
          "typeName": "object",
        },
        "__root#6#0": {
          "aliasName": "number",
          "deprecated": undefined,
          "description": "Maximum number of requests that can be made inside a window",
          "infoTags": [],
          "primitive": "number",
          "type": "primitive",
          "typeName": "number",
        },
        "__root#6#1": {
          "aliasName": "number",
          "deprecated": undefined,
          "description": "Remaining requests after this verification",
          "infoTags": [],
          "primitive": "number",
          "type": "primitive",
          "typeName": "number",
        },
        "__root#6#2": {
          "aliasName": "number",
          "deprecated": undefined,
          "description": "Unix timestamp in milliseconds when the ratelimit will reset",
          "infoTags": [],
          "primitive": "number",
          "type": "primitive",
          "typeName": "number",
        },
        "__root#7": {
          "aliasName": "number",
          "deprecated": undefined,
          "description": "The number of requests that can be made with this key before it becomes invalid. If this field is null or undefined, the key has no request limit.",
          "infoTags": [],
          "primitive": "number",
          "type": "primitive",
          "typeName": "number",
        },
        "__root#8": {
          "aliasName": "string",
          "deprecated": undefined,
          "description": "If the key is invalid this field will be set to the reason why it is invalid.
    Possible values are:
    - NOT_FOUND: the key does not exist or has expired
    - FORBIDDEN: the key is not allowed to access the api
    - USAGE_EXCEEDED: the key has exceeded its request limit
    - RATE_LIMITED: the key has been ratelimited
    - UNAUTHORIZED: the key is not authorized
    - DISABLED: the key is disabled
    - INSUFFICIENT_PERMISSIONS: you do not have the required permissions to perform this action
    ",
          "infoTags": [
            {
              "id": "enum",
              "label": "Value in",
              "list": [
                ""NOT_FOUND"",
                ""FORBIDDEN"",
                ""USAGE_EXCEEDED"",
                ""RATE_LIMITED"",
                ""UNAUTHORIZED"",
                ""DISABLED"",
                ""INSUFFICIENT_PERMISSIONS"",
              ],
            },
          ],
          "primitive": "string",
          "type": "primitive",
          "typeName": "string",
        },
        "__root#9": {
          "aliasName": "boolean",
          "deprecated": undefined,
          "description": "Sets the key to be enabled or disabled. Disabled keys will not verify.",
          "infoTags": [],
          "primitive": "boolean",
          "type": "primitive",
          "typeName": "boolean",
        },
      },
    }
  `);
});

test('explicit title of a composed schema is its alias (#3529)', () => {
  const doc = createMagicProxy({
    components: {
      schemas: {
        Base: { title: 'Base', type: 'object', properties: { id: { type: 'string' } } },
        ChildA: {
          title: 'ChildA',
          allOf: [
            { $ref: '#/components/schemas/Base' },
            { type: 'object', properties: { a: { type: 'string' } } },
          ],
        },
        ChildB: {
          title: 'ChildB',
          allOf: [
            { $ref: '#/components/schemas/Base' },
            { type: 'object', properties: { b: { type: 'string' } } },
          ],
        },
        Payload: {
          title: 'Payload',
          allOf: [
            { description: 'Event payload.' },
            {
              oneOf: [
                { $ref: '#/components/schemas/ChildA' },
                { $ref: '#/components/schemas/ChildB' },
              ],
            },
          ],
        },
        Root: {
          type: 'object',
          properties: { payload: { $ref: '#/components/schemas/Payload' } },
        },
      },
    },
  }) as any;

  const out = generateSchemaUI({
    root: doc.components.schemas.Root,
    renderMarkdown: (md) => md,
    renderCodeblock: () => null,
  });
  const payload = readAll(out).refs['#/components/schemas/Payload'];
  expect(payload.aliasName).toBe('Payload');
  expect(payload.typeName).toBe('ChildA | ChildB');
  expect(payload.type === 'or' && payload.items.map((item) => item.name)).toEqual([
    'ChildA',
    'ChildB',
  ]);
});

test('`oneOf` variants keep the required properties of the parent', () => {
  const doc = createMagicProxy({
    components: {
      schemas: {
        Payment: {
          type: 'object',
          required: ['amount'],
          properties: { amount: { type: 'integer' } },
          oneOf: [{ required: ['card'], properties: { card: { type: 'string' } } }],
        },
      },
    },
  }) as any;

  const out = generateSchemaUI({
    root: doc.components.schemas.Payment,
    renderMarkdown: (md) => md,
    renderCodeblock: () => null,
  });
  const { refs } = readAll(out);
  const root = refs[out.$root];
  expect(root.type).toBe('or');
  const variant = root.type === 'or' ? refs[root.items[0].$type] : undefined;
  expect(
    variant?.type === 'object' && variant.props.map(({ name, required }) => ({ name, required })),
  ).toEqual([
    { name: 'amount', required: true },
    { name: 'card', required: true },
  ]);
});

test('nested property intersections dedupe titles (#3529)', () => {
  const doc = createMagicProxy({
    components: {
      schemas: {
        NamedItem: { title: 'NamedItem', type: 'object' },
        BaseConfig: { title: 'BaseConfig', type: 'object' },
        DerivedConfig: {
          title: 'DerivedConfig',
          allOf: [{ $ref: '#/components/schemas/BaseConfig' }, { type: 'object' }],
        },
        BaseSettings: {
          title: 'BaseSettings',
          type: 'object',
          properties: {
            config: { $ref: '#/components/schemas/BaseConfig' },
            items: { type: 'array', items: { $ref: '#/components/schemas/NamedItem' } },
          },
        },
        DerivedSettings: {
          title: 'DerivedSettings',
          allOf: [
            { $ref: '#/components/schemas/BaseSettings' },
            {
              properties: {
                config: { $ref: '#/components/schemas/DerivedConfig' },
                items: { items: { $ref: '#/components/schemas/NamedItem' } },
              },
            },
          ],
        },
      },
    },
  }) as any;

  const out = generateSchemaUI({
    root: doc.components.schemas.DerivedSettings,
    renderMarkdown: (md) => md,
    renderCodeblock: () => null,
  });
  const root = out.refs[out.$root];
  expect(root.aliasName).toBe('DerivedSettings');
  const props = root.type === 'object' ? root.props : [];
  const labels = Object.fromEntries(props.map((p) => [p.name, out.refs[p.$type].aliasName]));
  expect(labels).toEqual({ config: 'DerivedConfig', items: 'array<NamedItem>' });
});

test('untitled `allOf` keeps combined alias', () => {
  const merged = mergeAllOf({
    allOf: [
      { title: 'Readable', type: 'object', properties: { a: { type: 'string' } } },
      { title: 'Writable', type: 'object', properties: { b: { type: 'string' } } },
    ],
  });
  expect(stringify(merged, { alias: true })).toBe('Readable & Writable');
});

test('subtypes listed in `oneOf` of the parent they extend (#3724)', () => {
  const doc = createMagicProxy({
    components: {
      schemas: {
        RuleNode: {
          oneOf: [
            { $ref: '#/components/schemas/GroupNode' },
            { $ref: '#/components/schemas/ConditionNode' },
          ],
        },
        GroupNode: {
          allOf: [
            { $ref: '#/components/schemas/RuleNode' },
            {
              type: 'object',
              properties: {
                children: { type: 'array', items: { $ref: '#/components/schemas/RuleNode' } },
              },
            },
          ],
        },
        ConditionNode: { type: 'object', properties: { field: { type: 'string' } } },
      },
    },
    body: { $ref: '#/components/schemas/RuleNode' },
  }) as any;

  const { $root, refs } = readAll(
    generateSchemaUI({
      root: doc.body,
      renderMarkdown: (md) => md,
      renderCodeblock: () => null,
    }),
  );
  const root = refs[$root];
  expect(root.typeName).toBe('GroupNode | ConditionNode');

  const group = root.type === 'or' ? refs[root.items[0].$type] : undefined;
  const props = group?.type === 'object' ? group.props : [];
  expect(props.map((prop) => [prop.name, refs[prop.$type].typeName])).toEqual([
    ['children', 'array<RuleNode>'],
  ]);
});

test('titled schema with a `type` array prints its types', () => {
  const schema = { title: 'Age', type: ['integer', 'null'] } as const;
  expect(stringify(schema)).toBe('integer | null');
  expect(stringify(schema, { alias: true })).toBe('Age');
});

test('`const` schemas print their value', () => {
  expect(stringify({ oneOf: [{ const: 'asc' }, { const: 'desc' }] })).toBe('"asc" | "desc"');
  expect(stringify({ type: 'string', const: 'dog' })).toBe('"dog"');
  expect(stringify({ oneOf: [{ const: null }, { const: 'asc' }] })).toBe('"asc" | null');
  expect(stringify({ oneOf: [{ title: 'Ascending', const: 'asc' }] }, { alias: true })).toBe(
    'Ascending',
  );
});

test('schemas with untyped subschemas print a type', () => {
  // `PATCH /repos/{owner}/{repo}/code-scanning/alerts/{alert_number}` of GitHub
  const body = {
    type: 'object',
    properties: { state: { type: 'string' }, assignees: { type: 'array' } },
    anyOf: [{ required: ['state'] }, { required: ['assignees'] }],
  } as const;
  expect(stringify(body)).toBe('object');
  expect(stringify({ type: 'array', items: body })).toBe('array<object>');
  expect(stringify({ ...body, type: ['object', 'null'] })).toBe('object | null');

  expect(stringify({ type: 'object', not: { required: ['state'] } })).toBe('object');
  expect(stringify({ not: { type: 'string' } })).toBe('not (string)');

  // `Any | None` of Pydantic
  expect(stringify({ anyOf: [{}, { type: 'null' }] })).toBe('unknown');
  expect(stringify({ anyOf: [{}, { type: 'string' }, { type: 'null' }] })).toBe('string | null');
});

test('enum values keep their descriptions by value or index', () => {
  const generate = (schema: object) =>
    generateSchemaUI({
      root: { type: 'string', enum: ['moon', 'comet', 'constructor'], ...schema },
      renderMarkdown: (md) => `md:${md}`,
      renderCodeblock: () => null,
    }).refs.__root.infoTags;

  expect(generate({ 'x-enumDescriptions': { moon: 'A satellite' } })).toEqual([
    {
      id: 'enum',
      label: 'Value in',
      list: [{ value: '"moon"', description: 'md:A satellite' }, '"comet"', '"constructor"'],
    },
  ]);
  expect(generate({ 'x-enum-descriptions': ['A satellite', 'An icy body'] })).toEqual([
    {
      id: 'enum',
      label: 'Value in',
      list: [
        { value: '"moon"', description: 'md:A satellite' },
        { value: '"comet"', description: 'md:An icy body' },
        '"constructor"',
      ],
    },
  ]);
});

test('`transform` changes the data of every schema', () => {
  const { $root, refs } = readAll(
    generateSchemaUI({
      root: {
        type: 'object',
        properties: { age: { type: 'integer', minimum: 0, maximum: 18 } },
      },
      renderMarkdown: (md) => md,
      renderCodeblock: () => null,
      transform(data, { schema }) {
        if (typeof schema === 'boolean') return data;
        return {
          ...data,
          infoTags: data.infoTags?.map((tag) =>
            tag.id === 'range' ? { ...tag, value: `[${schema.minimum}, ${schema.maximum}]` } : tag,
          ),
        };
      },
    }),
  );
  const root = refs[$root];
  const age = root.type === 'object' ? refs[root.props[0].$type] : undefined;
  expect(age?.infoTags).toEqual([{ id: 'range', label: 'Range', value: '[0, 18]' }]);
});

test('raw binary is a file', () => {
  expect(stringify({ type: 'string', format: 'binary' })).toBe('file');
  // OpenAPI 3.1
  expect(stringify({ contentMediaType: 'application/octet-stream' })).toBe('file');
  expect(stringify({ contentMediaType: 'Application/Octet-Stream; charset=binary' })).toBe('file');
  // `bytes` of FastAPI
  expect(stringify({ type: 'string', contentMediaType: 'application/octet-stream' })).toBe('file');
  // encoded as text
  expect(stringify({ contentMediaType: 'application/json' })).not.toBe('file');
  expect(
    stringify({
      contentMediaType: 'application/octet-stream',
      contentEncoding: 'base64',
    }),
  ).not.toBe('file');
});

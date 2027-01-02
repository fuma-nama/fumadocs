import { expect, test } from 'vitest';
import { sample } from '@/sample';
import type { JsonSchema } from '@/types';
import { createMagicProxy } from '@scalar/json-magic/magic-proxy';

test('additional property examples leave declared keys for their own schemas', () => {
  const schema = {
    type: 'object',
    properties: { property1: { const: 'declared' } },
    additionalProperties: { type: 'integer' },
  } as const;

  expect(sample(schema)).toEqual({ property1: 'declared', property2: 0, property3: 0 });
  expect(sample(schema, { skipNonRequired: true })).toEqual({ property2: 0, property3: 0 });
});

test('sample properties named `__proto__` & `constructor`', () => {
  const schema = JSON.parse(
    '{"type":"object","properties":{"__proto__":{"type":"string"},"constructor":{"type":"number"}}}',
  );

  expect(JSON.stringify(sample(schema))).toBe('{"__proto__":"string","constructor":0}');
  expect(
    JSON.stringify(
      sample({ allOf: [schema, { type: 'object', properties: { name: { type: 'string' } } }] }),
    ),
  ).toBe('{"__proto__":"string","constructor":0,"name":"string"}');
});

test('sample a primitive $ref wrapped in allOf', () => {
  const doc = createMagicProxy({
    components: {
      schemas: {
        Timestamp: { type: 'string', format: 'date-time' },
        Item: {
          type: 'object',
          properties: {
            created: {
              allOf: [{ $ref: '#/components/schemas/Timestamp' }],
              description: 'Creation time',
            },
          },
        },
      },
    },
  }) as any;

  expect(sample(doc.components.schemas.Item)).toEqual({ created: '2019-08-24T14:15:22Z' });
});

test('sample a map with maxProperties', () => {
  expect(
    sample({ type: 'object', additionalProperties: { type: 'integer' }, maxProperties: 1 }),
  ).toEqual({ property1: 0 });
});

test.each([
  [{ minimum: 2.75 }, 3],
  [{ maximum: -2.25 }, -3],
] as const)('sample an integer for a fractional inclusive bound %j', (bound, expected) => {
  expect(sample({ type: 'integer', ...bound })).toBe(expected);
});

test('fractional inclusive bounds respect the sampled type', () => {
  expect(sample({ type: ['integer', 'null'], minimum: 2.75 })).toBe(3);
  expect(sample({ type: 'number', minimum: 2.75 })).toBe(2.75);
});

test.each<Partial<Record<'minimum' | 'exclusiveMinimum' | 'maximum' | 'exclusiveMaximum', number>>>(
  [
    { exclusiveMinimum: 0.1, exclusiveMaximum: 0.9 },
    { exclusiveMinimum: 0.9, exclusiveMaximum: 1 },
    { exclusiveMinimum: 0, maximum: 0.75 },
    { exclusiveMinimum: -0.9, maximum: -0.5 },
    { minimum: 0, exclusiveMinimum: 0 },
  ],
)('sample a number within %j', (bounds) => {
  const value = sample({ type: 'number', ...bounds });

  expect(value).toBeGreaterThanOrEqual(bounds.minimum ?? -Infinity);
  expect(value).toBeGreaterThan(bounds.exclusiveMinimum ?? -Infinity);
  expect(value).toBeLessThanOrEqual(bounds.maximum ?? Infinity);
  expect(value).toBeLessThan(bounds.exclusiveMaximum ?? Infinity);
});

test('sample minItems of an array without an item schema', () => {
  expect(sample({ type: 'array', minItems: 3, uniqueItems: true })).toEqual([0, 1, 2]);
  expect(
    sample({ type: 'array', prefixItems: [{ type: 'string' }], minItems: 3, uniqueItems: true }),
  ).toEqual(['string', 1, 2]);
  expect(sample({ type: 'array', prefixItems: [] })).toEqual([]);
});

test('sample the items after the prefix of a tuple', () => {
  expect(
    sample({
      type: 'array',
      prefixItems: [{ type: 'number' }],
      items: { type: 'string' },
      minItems: 3,
    }),
  ).toEqual([0, 'string', 'string']);
  expect(sample({ type: 'array' })).toEqual([]);
});

test.each([0, 1])('respect maxItems=%s on a tuple prefix', (maxItems) => {
  expect(
    sample({
      type: 'array',
      prefixItems: [{ const: 'first' }, { const: 'second' }],
      maxItems,
    }),
  ).toEqual(['first', 'second'].slice(0, maxItems));
});

test('sample a $ref with a bare `%`', () => {
  const doc = createMagicProxy({
    $defs: { '100%': { type: 'string' } },
    type: 'object',
    properties: { rate: { $ref: '#/$defs/100%' } },
  });

  expect(sample(doc)).toEqual({ rate: 'string' });
});

test.each([
  [[{ type: 'integer', minimum: 5 }, { description: 'Age' }], 5],
  [[{ type: 'string', enum: ['on', 'off'] }, { type: 'string' }], 'on'],
  [[{ type: 'string', format: 'date' }, { description: 'Day' }], '2019-08-24'],
  [[{ type: 'array', items: { type: 'string' } }, { description: 'Tags' }], ['string']],
] as const)('sample an allOf of values with every member: %j', (allOf, expected) => {
  expect(sample({ type: 'object', properties: { value: { allOf } } })).toEqual({ value: expected });
});

test('sample an allOf of objects with the examples of members', () => {
  expect(
    sample({
      allOf: [
        { type: 'object', properties: { id: { type: 'string' } }, examples: [{ id: 'a' }] },
        { type: 'object', properties: { name: { type: 'string' } } },
      ],
    }),
  ).toEqual({ id: 'a', name: 'string' });
});

test('sample a recursive allOf', () => {
  const doc = createMagicProxy({
    $defs: {
      Node: { allOf: [{ type: 'array', items: { $ref: '#/$defs/Node' } }, { title: 'Node' }] },
    },
    $ref: '#/$defs/Node',
  });
  expect(sample(doc)).toEqual([[]]);

  const node: { allOf: object[] } = { allOf: [{ title: 'Node' }] };
  node.allOf.push({ type: 'array', items: node });
  expect(sample({ type: 'object', properties: { node } })).toEqual({ node: [[]] });
});

const user = {
  type: 'object',
  properties: { name: { type: 'string' }, age: { type: 'integer' } },
} as const;

test.each([
  ['a member of `allOf`', { allOf: [user, { required: ['name'] }] }],
  ['the parent of `allOf`', { allOf: [user], required: ['name'] }],
  ['a nested `allOf`', { allOf: [{ allOf: [user] }, { allOf: [{ required: ['name'] }] }] }],
  [
    'the sampled member of `oneOf`',
    { ...user, oneOf: [{ required: ['name'] }, { required: ['age'] }] },
  ],
  [
    'the sampled member of `anyOf`',
    { ...user, anyOf: [{ required: ['name'] }, { required: ['age'] }] },
  ],
  ['the parent of `oneOf`', { required: ['name'], oneOf: [user] }],
  ['a nested member of `anyOf`', { anyOf: [{ ...user, anyOf: [{ required: ['name'] }] }] }],
  ['a union in `allOf`', { allOf: [user, { oneOf: [{ required: ['name'] }] }] }],
] as [string, JsonSchema][])('sample a property required by %s', (_, schema) => {
  expect(sample(schema, { skipNonRequired: true })).toEqual({ name: 'string' });
});

test('sample a property required next to a $ref', () => {
  const doc = createMagicProxy({
    $defs: { User: user, Create: { $ref: '#/$defs/User', required: ['name'] } },
  }) as any;

  expect(sample({ allOf: [doc.$defs.Create] }, { skipNonRequired: true })).toEqual({
    name: 'string',
  });
});

test('sample a property required by another schema from all its declarations', () => {
  const kind = { type: 'string', enum: ['cat'] } as const;
  const described = { properties: { kind: { description: 'The kind' } } };

  for (const allOf of [
    [{ properties: { kind } }, described, { required: ['kind'] }],
    // the member declaring it requires it
    [{ properties: { kind }, required: ['kind'] }, described],
  ]) {
    expect(sample({ allOf }, { skipNonRequired: true })).toEqual({ kind: 'cat' });
  }
});

test('required properties apply to their own object only', () => {
  const schema = {
    allOf: [
      { type: 'object', properties: { name: { type: 'string' }, owner: user } },
      { required: ['name', 'owner'] },
    ],
  } as const;

  expect(sample(schema, { skipNonRequired: true })).toEqual({ name: 'string', owner: {} });
});

test('required properties of other schemas do not change the sampled values', () => {
  const options = { skipNonRequired: true };
  const named = { properties: { name: { type: 'string' } } } as const;
  const examples = [{ id: 1, name: 'Bob' }];

  expect(
    sample({ allOf: [{ type: 'object', examples }, named, { required: ['name'] }] }, options),
  ).toEqual({ id: 1, name: 'Bob' });
  // the example of the whole schema is kept as is
  expect(
    sample({ examples: [{ id: 1 }], allOf: [named, { required: ['name'] }] }, options),
  ).toEqual({ id: 1 });

  const member = { type: 'object', examples: [{ id: 1 }] } as const;
  expect(sample({ ...named, required: ['name'], oneOf: [member] }, options)).toEqual({
    id: 1,
    name: 'string',
  });
  expect(member.examples).toEqual([{ id: 1 }]);
});

test('skip a read-only property required by another schema', () => {
  const id = { type: 'string', readOnly: true } as const;
  const described = { properties: { id: { type: 'string', description: 'User ID' } } } as const;
  const options = { skipNonRequired: true, skipReadOnly: true };

  expect(
    sample({ allOf: [{ properties: { id } }, described, { required: ['id'] }] }, options),
  ).toEqual({});
  expect(sample({ allOf: [{ properties: { id }, required: ['id'] }, described] }, options)).toEqual(
    {},
  );
  // composed by different levels
  const inner = {
    allOf: [{ properties: { id: { type: 'string' } } }, { required: ['id'] }],
  } as const;
  expect(sample({ allOf: [inner, { properties: { id } }] }, options)).toEqual({});
});

test('sample the required properties of schemas composing each other', () => {
  const doc = createMagicProxy({
    $defs: {
      Pet: {
        type: 'object',
        properties: { type: { type: 'string' }, name: { type: 'string' } },
        required: ['type'],
        oneOf: [{ $ref: '#/$defs/Cat' }, { $ref: '#/$defs/Dog' }],
      },
      Cat: { allOf: [{ $ref: '#/$defs/Pet' }, { required: ['name'] }] },
      Dog: {
        allOf: [
          { $ref: '#/$defs/Pet' },
          { properties: { bark: { type: 'boolean' } }, required: ['bark'] },
        ],
      },
    },
  }) as any;

  const cat = { type: 'string', name: 'string' };
  expect(sample(doc.$defs.Pet, { skipNonRequired: true })).toEqual(cat);
  expect(sample(doc.$defs.Cat, { skipNonRequired: true })).toEqual(cat);
  expect(sample(doc.$defs.Dog, { skipNonRequired: true })).toEqual({ type: 'string', bark: true });
});

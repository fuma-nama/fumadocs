import { expect, test } from 'vitest';
import { sample } from '@/sample';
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

test('sample one item for `contains`', () => {
  const items = { type: 'string', enum: ['x', 'y'] } as const;
  const contains = { type: 'string', enum: ['z', 'y'] } as const;

  expect(sample({ type: 'array', items, contains, minItems: 2 })).toEqual(['y', 'x']);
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
  [
    [
      { type: 'string', minLength: 8 },
      { type: 'string', maxLength: 9 },
    ],
    'stringst',
  ],
  [
    [
      { type: 'array', enum: [[1], [2]] },
      { type: 'array', enum: [[2], [3]] },
    ],
    [2],
  ],
  [[{ type: 'array', items: { type: 'string' } }, { contains: { const: 'x' } }], ['x']],
  [
    [
      { type: 'array', prefixItems: [{ const: 'x' }] },
      { type: 'array', prefixItems: [{ type: 'string' }, { type: 'number' }] },
    ],
    ['x', 0],
  ],
] as const)('sample an allOf of values with every member: %j', (allOf, expected) => {
  expect(sample({ allOf })).toEqual(expected);
  expect(sample({ type: 'object', properties: { value: { allOf } } })).toEqual({ value: expected });
});

test.each([
  [{ type: 'array', items: { $ref: '#/$defs/Node' } }, [[]]],
  [{ type: 'object', properties: { next: { $ref: '#/$defs/Node' } } }, { next: {} }],
] as const)('sample a recursive allOf: %j', (schema, expected) => {
  const doc = createMagicProxy({
    $defs: { Node: { allOf: [schema, { description: 'Node' }] } },
    $ref: '#/$defs/Node',
  });

  expect(sample(doc)).toEqual(expected);
});

test('sample a recursive schema with its own type next to unions', () => {
  const Node = {
    type: 'object',
    allOf: [
      { properties: { next: { $ref: '#/$defs/Node' } } },
      { anyOf: [{ description: 'A' }, { description: 'B' }] },
    ],
  };

  expect(sample(createMagicProxy({ $defs: { Node }, $ref: '#/$defs/Node' }))).toEqual({
    next: {},
  });
});

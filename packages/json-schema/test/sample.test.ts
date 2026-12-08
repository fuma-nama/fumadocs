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
  [0.1, 0.9],
  [0.9, 1],
])('sample a number inside the exclusive range (%s, %s)', (exclusiveMinimum, exclusiveMaximum) => {
  const value = sample({ type: 'number', exclusiveMinimum, exclusiveMaximum });

  expect(value).toBeGreaterThan(exclusiveMinimum);
  expect(value).toBeLessThan(exclusiveMaximum);
});

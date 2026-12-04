import { expect, test } from 'vitest';
import { sample } from '@/sample';
import { createMagicProxy } from '@scalar/json-magic/magic-proxy';

test('samples the remaining items after an array prefix', () => {
  expect(
    sample({
      type: 'array',
      prefixItems: [{ const: 'version' }],
      items: { type: 'integer', minimum: 1 },
      minItems: 3,
    }),
  ).toEqual(['version', 1, 1]);
});

test('limits the sampled prefix to maxItems', () => {
  expect(
    sample({
      type: 'array',
      prefixItems: [{ const: 'first' }, { const: 'second' }],
      items: false,
      maxItems: 1,
    }),
  ).toEqual(['first']);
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

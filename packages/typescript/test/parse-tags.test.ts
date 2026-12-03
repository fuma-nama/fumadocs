import { expect, test } from 'vitest';
import { parseTags } from '@/lib/parse-tags';

test('param tags with and without a hyphen', () => {
  const { params } = parseTags([
    { name: 'param', text: 'event - the change event' },
    { name: 'param', text: 'value The new value, e.g. -1' },
    { name: 'param', text: 'name A well-known name' },
    { name: 'param', text: 'options' },
  ]);

  expect(params).toEqual([
    { name: 'event', description: 'the change event' },
    { name: 'value', description: 'The new value, e.g. -1' },
    { name: 'name', description: 'A well-known name' },
    { name: 'options', description: '' },
  ]);
});

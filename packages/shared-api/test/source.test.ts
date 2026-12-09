import { expect, test } from 'vitest';
import { toMetaFiles, toVirtualFiles } from '../src/source';

interface Entry {
  type: 'page' | 'group';
  path: string;
  info: { title: string };
  entries?: Entry[];
}

test('emits portable virtual paths for pages and their navigation metadata', () => {
  const entries: Entry[] = [
    {
      type: 'group',
      path: 'api\\queries',
      info: { title: 'Queries' },
      entries: [{ type: 'page', path: 'api/queries/orders.mdx', info: { title: 'Orders' } }],
    },
  ];
  const options = { baseDir: 'reference\\(graphql)', meta: true };

  expect(toVirtualFiles(entries, options, (entry) => entry.info).map((file) => file.path)).toEqual([
    'reference/(graphql)/api/queries/orders.mdx',
  ]);
  expect(toMetaFiles([entries], options).map((file) => [file.path, file.data.pages])).toEqual([
    ['reference/(graphql)/meta.json', ['api/queries']],
    ['reference/(graphql)/api/queries/meta.json', ['orders']],
  ]);
});

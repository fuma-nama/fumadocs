import { expect, test } from 'vitest';
import { toMetaFiles } from '@/source';

interface Entry {
  type: string;
  path: string;
  info: { title: string };
  entries?: Entry[];
}

test('lists the pages of a folder relative to it', () => {
  const info = { title: 'Events' };
  const page = (path: string): Entry => ({ type: 'page', path, info });
  const group: Entry = {
    type: 'group',
    path: 'museum/events',
    info,
    entries: [page('museum/events/list.mdx'), page('museum/overview.mdx')],
  };

  const files = toMetaFiles([[group]], { baseDir: 'api', meta: true });
  expect(files.map((file) => [file.path, file.data.pages])).toEqual([
    ['api/meta.json', ['museum/events']],
    ['api/museum/events/meta.json', ['list', '../overview']],
  ]);
});

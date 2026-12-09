import { posix } from 'node:path';
import { PathUtils, type MetaData, type PageData, type VirtualFile } from 'fumadocs-core/source';

export interface SourceOptions {
  baseDir?: string;
  /** Generate `meta.json` files */
  meta?: boolean | { folderStyle?: 'folder' | 'separator' };
}

interface Entry<E = unknown> {
  type: string;
  path: string;
  info: { title: string; description?: string };
  entries?: E[];
}

/** convert output entries into pages for `loader()` */
export function toVirtualFiles<E extends Entry<E>, Data extends PageData>(
  entries: E[],
  { baseDir = '' }: SourceOptions,
  toPage: (entry: Exclude<E, { type: 'group' }>) => Data,
): VirtualFile<{ pageData: Data; metaData: MetaData }>[] {
  const files: VirtualFile<{ pageData: Data; metaData: MetaData }>[] = [];
  const root = PathUtils.slash(baseDir);

  function scan(entries: E[]) {
    for (const entry of entries) {
      if (entry.type === 'group') {
        scan(entry.entries!);
        continue;
      }

      files.push({
        type: 'page',
        path: posix.join(root, PathUtils.slash(entry.path)),
        data: toPage(entry as Exclude<E, { type: 'group' }>),
        // generated pages have no translations, share them with every language
        locale: '$',
      });
    }
  }

  scan(entries);
  return files;
}

/** the `meta.json` of each folder, from the output entries of each schema */
export function toMetaFiles<E extends Entry<E>>(
  schemas: Iterable<E[]>,
  { baseDir = '', meta = false }: SourceOptions,
): Extract<VirtualFile, { type: 'meta' }>[] {
  if (!meta) return [];
  const root = PathUtils.slash(baseDir);
  const { folderStyle = 'folder' } = typeof meta === 'object' ? meta : {};
  // schemas can share a folder, like the root folder
  const folders = new Map<string, { group?: E; entries: Map<string, E> }>();

  function scan(entries: E[], group?: E) {
    const dir = PathUtils.slash(group?.path ?? '');
    let folder = folders.get(dir);
    if (!folder) folders.set(dir, (folder = { group, entries: new Map() }));

    for (const entry of entries) {
      const entryPath = PathUtils.slash(entry.path);
      if (!folder.entries.has(entryPath)) folder.entries.set(entryPath, entry);
      if (entry.type === 'group') scan(entry.entries!, entry);
    }
  }

  for (const entries of schemas) scan(entries);
  const files: Extract<VirtualFile, { type: 'meta' }>[] = [];
  for (const [dir, { group, entries }] of folders) {
    const pages: string[] = [];
    for (const [entryPath, entry] of entries) {
      const relativePath = dir ? posix.relative(dir, entryPath) : entryPath;

      if (entry.type !== 'group')
        pages.push(relativePath.slice(0, -posix.extname(entryPath).length));
      else if (folderStyle === 'folder') pages.push(relativePath);
      else pages.push(`---${entry.info.title}---`, `...${relativePath}`);
    }

    if (pages.length === 0) continue;
    files.push({
      type: 'meta',
      path: posix.join(root, dir, 'meta.json'),
      data: { title: group?.info.title, description: group?.info.description, pages },
      locale: '$',
    });
  }

  return files;
}

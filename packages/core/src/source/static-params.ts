import { dirname } from './path';
import type { Params } from './source';

/** a dynamic segment, like `[framework]` of `[framework]/docs` and `[framework].mdx` */
const segmentRegex = /(^|\/)\[([^\]/]+)\]/g;

/** the names of the params in a path, like `framework` in `[framework]/docs` */
export function segmentNames(path: string): string[] {
  return Array.from(path.matchAll(segmentRegex), (match) => match[2]);
}

/** whether a path has dynamic segments, like `[framework]/deploy.mdx` */
export function isDynamicPath(path: string): boolean {
  return path.search(segmentRegex) !== -1;
}

export interface StaticParamsOptions {
  /** the `staticParams` of the file itself, like in its frontmatter */
  staticParams?: Params[];
  /**
   * Read the `staticParams` of a meta file in the storage, by its path without the extension, like
   * `[framework]/meta`. `undefined` when the file doesn't exist or lists none.
   */
  readStaticParams: (path: string) => Params[] | undefined;
}

/**
 * The params of each page that a page file of a dynamic path makes, like `[framework]/deploy.mdx`. Each `[name]`
 * takes its values from the nearest list that has it: the file's own `staticParams`, then the meta files of its
 * folder, of the parent folder, up to the root. `undefined` when the path isn't dynamic or nothing lists them, the
 * file is then a page at its literal path.
 *
 * In each folder, the meta file of its language comes first, like `meta.cn.json` for `deploy.cn.mdx`, then `meta.$.json`
 * and `meta.json`.
 *
 * @param file - the path of the file, relative to the content directory
 */
export function getStaticParams(
  file: string,
  { staticParams, readStaticParams }: StaticParamsOptions,
): Params[] | undefined {
  if (!file.includes('[')) return;
  const names = segmentNames(file);
  if (names.length === 0) return;
  const slash = file.lastIndexOf('/');
  const parts = file.slice(slash + 1).split('.');
  // like the storage, the files of its language, then those shared by every language, then the default ones
  const metaNames =
    parts.length > 2 ? [`meta.${parts.at(-2)}`, 'meta.$', 'meta'] : ['meta', 'meta.$'];

  let pending = names;
  /** the lists it reads are further from the file each time, they come first */
  let combinations: Params[] = [{}];
  const read = (list: Params[] | undefined) => {
    if (!list) return;
    const own = pending.filter((name) => list.some((entry) => Object.hasOwn(entry, name)));
    if (own.length === 0) return;
    pending = pending.filter((name) => !own.includes(name));
    const values = new Set<string>();
    const next: Params[] = [];
    for (const entry of list) {
      for (const name of own) if (!Object.hasOwn(entry, name)) throw unlisted(name, file);
      // own keys, even `__proto__`
      const params: Params = Object.fromEntries(own.map((name) => [name, entry[name]]));
      const key = JSON.stringify(params);
      if (values.has(key)) continue;
      values.add(key);
      for (const combination of combinations) next.push({ ...params, ...combination });
    }
    combinations = next;
  };

  read(staticParams);
  // its folder, then the parent folders up to the root
  let folder = file.slice(0, Math.max(slash, 0));
  while (pending.length > 0) {
    for (const name of metaNames) read(readStaticParams(folder ? `${folder}/${name}` : name));
    if (!folder) break;
    folder = folder.slice(0, Math.max(folder.lastIndexOf('/'), 0));
  }
  if (pending.length === names.length) return;
  if (pending.length > 0) throw unlisted(pending[0], file);

  // with keys in the order of its segments
  return combinations.map((params) =>
    Object.fromEntries(names.map((name) => [name, params[name]])),
  );
}

function unlisted(name: string, file: string): Error {
  return new Error(`No value of "[${name}]" is listed for "${file}"`);
}

/**
 * The params of each dynamic folder, like `[framework]`: those that the pages under it fill. The meta files of a
 * folder are made at them, a folder of pages at their literal path is at `{}`.
 *
 * @param pages - the paths of pages with their params from {@link getStaticParams}
 */
export function getFolderParams(
  pages: Iterable<[path: string, params: Params[] | undefined]>,
): Map<string, Params[]> {
  const out = new Map<string, Params[]>();
  const seen = new Set<string>();
  for (const [file, list] of pages)
    for (const params of list ?? [{}])
      // up to the first folder that has them, its parent folders have them too
      for (let folder = dirname(file); isDynamicPath(folder); folder = dirname(folder)) {
        // own keys, even `__proto__`
        const at: Params = list
          ? Object.fromEntries(segmentNames(folder).map((name) => [name, params[name]]))
          : {};
        const key = `${folder}\0${JSON.stringify(at)}`;
        if (seen.has(key)) break;
        seen.add(key);
        const made = out.get(folder);
        if (made) made.push(at);
        else out.set(folder, [at]);
      }
  return out;
}

/** @internal */
export function fillParams(file: string, params: Params): string {
  return file.replace(segmentRegex, (segment, start: string, name: string) =>
    Object.hasOwn(params, name) ? start + params[name] : segment,
  );
}

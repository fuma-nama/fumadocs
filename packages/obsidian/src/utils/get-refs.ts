import type { ParsedFile } from '@/build-storage';
import path from 'node:path';
import { slash } from '@/utils/slash';
import { slug } from 'github-slugger';

export function getFileHref(ref: ParsedFile, sourceFile: ParsedFile, heading?: string) {
  // `encodeURI` keeps `#` and `?`, which end the pathname
  const url =
    (ref.format === 'media' && ref.url) ||
    encodeURI(getFilePath(ref, sourceFile)).replace(/[#?]/g, encodeURIComponent);

  if (!heading) return url;
  // Media fragments such as `page=3` are not note headings.
  if (ref.format === 'media') return `${url.split('#', 1)[0]}#${heading}`;
  return `${url}#${getHeadingHash(heading)}`;
}

export function getFilePath(ref: ParsedFile, sourceFile: ParsedFile) {
  const relative = slash(path.relative(path.dirname(sourceFile.path), ref.path));
  return relative.startsWith('../') ? relative : `./${relative}`;
}

export function getHeadingHash(heading: string) {
  // for refs to block Ids, ignore slugify
  return heading.startsWith('^') ? heading : slug(heading);
}

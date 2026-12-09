import type { ParsedFile } from '@/build-storage';
import path from 'node:path';
import { slash } from '@/utils/slash';
import { slug } from 'github-slugger';

export function getFileHref(ref: ParsedFile, sourceFile: ParsedFile, heading?: string) {
  if (ref.format === 'media' && ref.url) return ref.url;

  // `encodeURI` keeps `#` and `?`, which end the pathname
  let url = encodeURI(getFilePath(ref, sourceFile)).replace(/[#?]/g, encodeURIComponent);
  if (heading) url += `#${getHeadingHash(heading)}`;

  return url;
}

export function getFilePath(ref: ParsedFile, sourceFile: ParsedFile) {
  const relative = slash(path.relative(path.dirname(sourceFile.path), ref.path));
  return relative.startsWith('../') ? relative : `./${relative}`;
}

export function getHeadingHash(heading: string) {
  // for refs to block Ids, ignore slugify
  return heading.startsWith('^') ? heading : slug(heading);
}

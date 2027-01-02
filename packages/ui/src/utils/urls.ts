export function normalize(urlOrPath: string) {
  if (urlOrPath.length > 1 && urlOrPath.endsWith('/')) return urlOrPath.slice(0, -1);
  return urlOrPath;
}

function decode(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/**
 * @returns if `href` is matching the given pathname, either can be URI encoded
 */
export function isActive(href: string, pathname: string, nested = false): boolean {
  href = decode(normalize(href));
  pathname = decode(normalize(pathname));

  return href === pathname || (nested && pathname.startsWith(`${href}/`));
}

/** the URL hash without `#`, decoded like the browser does to find its target */
export function getHash(): string {
  return decode(window.location.hash.slice(1));
}

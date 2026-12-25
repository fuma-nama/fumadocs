import type { Parser } from '../types';

// the root element must be the SVG itself, so SVG embedded in HTML is skipped
const SVG_TAG_RE = /^<([-_.:a-zA-Z0-9]+:)?svg\s/;
// the leading `\s` and matching whole values keep names within other names or values from matching
const ATTRIBUTE_RE = /\s([^\s=]+)\s*=\s*(["'])(.*?)\2/gs;
const SVG_UNITS_RE = /in$|mm$|cm$|pt$|pc$|px$|em$|ex$/;

/**
 * CSS absolute lengths, in pixels. `em`/`ex` assume the 16px default font size,
 * which is the best guess available without rendering the document.
 */
const UNITS: Record<string, number> = {
  px: 1,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  pt: 96 / 72,
  pc: 16,
  em: 16,
  ex: 8,
};

const decoder = new TextDecoder('latin1');

function isWhiteSpace(chr: number): boolean {
  return chr === 0x20 || chr === 0x09 || chr === 0x0d || chr === 0x0a;
}

/**
 * Comments, `<?` declarations and tags. Unclosed ones match up to the end, so a scan never goes back to
 * retry from a later `<`, which is quadratic on `<`-riddled non-XML input.
 */
const MARKUP_RE =
  /<!--.*?(?:-->|$)|<\?.*?(?:\?>|$)|<[-_.:a-zA-Z0-9](?:[^>"']+|"[^"]*"|'[^']*')*>?/gs;

/** The first element-like tag, `<!` directives match nothing. */
function rootTag(str: string): string | undefined {
  for (const [tag] of str.matchAll(MARKUP_RE)) {
    if (tag[1] === '!' || tag[1] === '?') continue;
    // an unclosed tag can't be judged yet, wait for more data
    return tag.endsWith('>') ? tag : undefined;
  }
}

function canBeSvg(data: Uint8Array): boolean {
  let i = 0;

  // byte order mark
  if (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) i = 3;
  while (i < data.length && isWhiteSpace(data[i])) i++;

  if (i === data.length) return false;
  return data[i] === 0x3c; /* < */
}

/** Filters out NaN, Infinity and non-positive values. */
function isFinitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function unitOf(str: string): string {
  return str.match(SVG_UNITS_RE)?.[0] ?? 'px';
}

/** Length in pixels, or `NaN` when it isn't a usable number. */
function toPixels(str: string | undefined): number {
  if (!str) return Number.NaN;
  return Number.parseFloat(str) * UNITS[unitOf(str)];
}

export const svg: Parser = (data) => {
  if (!canBeSvg(data)) return;

  // latin1 maps every byte to the same code point ascii would, and the
  // attributes we look for never contain multi-byte characters
  const str = decoder.decode(data);

  const svgTag = rootTag(str);
  if (!svgTag || !SVG_TAG_RE.test(svgTag)) return;

  const attributes = new Map<string, string>();
  for (const [, name, , value] of svgTag.matchAll(ATTRIBUTE_RE)) {
    // percentages depend on the container, they are the same as no length
    if (!value.includes('%')) attributes.set(name, value);
  }
  const rawWidth = attributes.get('width');
  const rawHeight = attributes.get('height');

  const width = toPixels(rawWidth);
  const height = toPixels(rawHeight);

  // both dimensions given outright
  if (rawWidth && rawHeight) {
    if (!isFinitePositive(width) || !isFinitePositive(height)) return;
    return { width, height, type: 'svg', mime: 'image/svg+xml' };
  }

  // otherwise derive the missing one from the viewBox ratio
  const viewBox = attributes.get('viewBox') ?? attributes.get('viewbox');
  const parts = viewBox?.match(/[^\s,]+/g) ?? [];
  const vbWidth = Number.parseFloat(parts[2]);
  const vbHeight = Number.parseFloat(parts[3]);

  if (!isFinitePositive(vbWidth) || !isFinitePositive(vbHeight)) return;
  // the viewBox is a single coordinate system, mixed units make no sense
  if (unitOf(parts[2]) !== unitOf(parts[3])) return;

  const ratio = vbWidth / vbHeight;

  if (rawWidth) {
    if (!isFinitePositive(width)) return;
    return { width, height: width / ratio, type: 'svg', mime: 'image/svg+xml' };
  }

  if (rawHeight) {
    if (!isFinitePositive(height)) return;
    return { width: height * ratio, height, type: 'svg', mime: 'image/svg+xml' };
  }

  return {
    width: vbWidth * UNITS[unitOf(parts[2])],
    height: vbHeight * UNITS[unitOf(parts[3])],
    type: 'svg',
    mime: 'image/svg+xml',
  };
};

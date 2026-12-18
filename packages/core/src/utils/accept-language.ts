interface LanguageRange {
  /** lowercase language tag, or `*` */
  tag: string;
  subtags: number;
  quality: number;
}

interface Match {
  quality: number;
  /** index of the range in the header */
  order: number;
  /** subtags between the range and the language, `*` is the farthest */
  distance: number;
}

function parseAcceptLanguage(header: string): LanguageRange[] {
  const ranges: LanguageRange[] = [];

  for (const item of header.split(',')) {
    const [rawTag, ...params] = item.split(';');
    const tag = rawTag.trim().toLowerCase();
    let quality = 1;
    for (const param of params) {
      const [name, value = ''] = param.split('=');
      if (name.trim().toLowerCase() === 'q') quality = Number.parseFloat(value);
    }

    // drop malformed ranges instead of letting them accept or reject languages
    if (tag.length > 0 && quality >= 0 && quality <= 1)
      ranges.push({ tag, subtags: tag.split('-').length, quality });
  }

  return ranges;
}

function isPrefix(prefix: string, tag: string): boolean {
  return tag.startsWith(prefix) && (tag.length === prefix.length || tag[prefix.length] === '-');
}

/** The closest range decides, so `en-US;q=0, en` rejects `en-US` only. */
function matchLanguage(tag: string, ranges: LanguageRange[]): Match | undefined {
  const subtags = tag.split('-').length;
  let match: Match | undefined;

  for (let order = 0; order < ranges.length; order++) {
    const range = ranges[order];
    let distance: number;
    if (range.tag === '*') distance = Infinity;
    // `en` accepts `en-US`, `en-US` falls back to `en`
    else if (isPrefix(range.tag, tag) || isPrefix(tag, range.tag))
      distance = Math.abs(range.subtags - subtags);
    else continue;

    if (
      !match ||
      distance < match.distance ||
      (distance === match.distance && range.quality > match.quality)
    )
      match = { quality: range.quality, order, distance };
  }

  return match;
}

function isPreferred(a: Match, b: Match): boolean {
  if (a.quality !== b.quality) return a.quality > b.quality;
  if (a.order !== b.order) return a.order < b.order;
  return a.distance < b.distance;
}

/**
 * Pick the language of `available` that the `Accept-Language` header prefers, ties go to the
 * earlier one. A missing (`null`) header accepts every language.
 */
export function negotiateLanguage(header: string | null, available: string[]): string | undefined {
  const ranges = parseAcceptLanguage(header ?? '*');
  let result: string | undefined;
  let best: Match | undefined;

  for (const language of available) {
    const match = matchLanguage(language.toLowerCase(), ranges);
    if (match && match.quality > 0 && (!best || isPreferred(match, best))) {
      result = language;
      best = match;
    }
  }

  return result;
}

/** letters with a stroke have no decomposition in Unicode */
const letters: Record<string, string> = { đ: 'd', ł: 'l', ø: 'o' };

/**
 * Remove accents, search engines find words without them. Offsets in the result are the same as in `text`.
 */
export function foldAccents(text: string): string {
  return text.replace(/[\u0080-\uffff]/g, (char) => {
    const base = char
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f\u0653-\u0655]/g, '');
    return letters[base] ?? (base.length === 1 ? base : char);
  });
}

export function buildRegexFromQuery(query: string): RegExp | null {
  const source = foldAccents(query)
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '|');
  return source ? new RegExp(source, 'gi') : null;
}

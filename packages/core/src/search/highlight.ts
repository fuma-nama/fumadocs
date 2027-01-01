/** letters that Unicode doesn't decompose */
const baseLetters: Record<string, string> = {
  đ: 'd',
  Đ: 'D',
  ł: 'l',
  Ł: 'L',
  ø: 'o',
  Ø: 'O',
  ı: 'i',
};

/**
 * Replace accented letters with their base letter, like search engines do. Offsets stay the same.
 *
 * Only for alphabets where accents are optional: the marks of Indic scripts, Kana and Hangul make other letters.
 */
export function foldAccents(text: string): string {
  return text.replace(
    /[\u00c0-\u06ff\u1e00-\u1fff]/g,
    (char) => baseLetters[char] ?? char.normalize('NFD')[0],
  );
}

export function buildRegexFromQuery(query: string): RegExp | null {
  const source = foldAccents(query)
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '|');
  return source ? new RegExp(source, 'gi') : null;
}

/** words that lead into the phrase after them; a possessive may end a line when it balances better */
const leading = new Set(
  'a an the one every each all some no this that of from to in on with without for not and or by at as'.split(
    ' ',
  ),
);

/** the index of the space that balances the two lines best, or the title's length for one line */
export function headingBreak(title: string): number {
  let at = title.length;
  for (let i = title.indexOf(' '); i !== -1; i = title.indexOf(' ', i + 1)) {
    const word = title.slice(title.lastIndexOf(' ', i - 1) + 1, i).toLowerCase();
    if (leading.has(word)) continue;
    if (Math.abs(title.length - 2 * i) < Math.abs(title.length - 2 * at)) at = i;
  }
  return at;
}

/**
 * A fenced code block in Markdown, its fence outlasts the backtick runs of the code. Values other than strings are written as JSON.
 */
export function codeBlock(code: unknown, lang = typeof code === 'string' ? '' : 'json'): string {
  const text = typeof code === 'string' ? code : JSON.stringify(code, null, 2);
  let fence = '```';
  for (const [run] of text.matchAll(/`{3,}/g)) if (run.length >= fence.length) fence = `${run}\``;
  return `${fence}${lang}\n${text}\n${fence}`;
}

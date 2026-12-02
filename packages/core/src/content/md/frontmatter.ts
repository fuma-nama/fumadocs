/**
 * Inspired by https://github.com/jonschlinkert/gray-matter
 */
import { parse } from 'yaml';

interface Output {
  /**
   * The matter section, including the delimiter.
   */
  matter: string;
  content: string;
  data: unknown;
}

const regex = /^---\r?\n(?:---|(.+?)\r?\n---)\r?\n?/s;

/**
 * parse frontmatter, it supports only yaml format
 */
export function frontmatter(input: string): Output {
  const output: Output = { matter: '', data: {}, content: input };
  const source = input.startsWith('\uFEFF') ? input.slice(1) : input;
  const match = regex.exec(source);
  if (!match) {
    return output;
  }

  // get the raw front-matter block
  output.matter = match[0];
  output.content = source.slice(match[0].length);

  const loaded = parse(match[1] ?? '');
  output.data = loaded ?? {};

  return output;
}

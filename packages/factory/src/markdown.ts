import type { Nodes } from 'mdast';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';

// aligned, a long cell makes every row as long, and the text too long for GitHub
const markdown = remark().use(remarkGfm, { tablePipeAlign: false });

/** Keeps a plain text on GitHub, like a title or a commit message, from mentioning people and closing issues. */
export const defuseText = (text: string) => text.replace(/@(?=\w)|(?:#|\bGH-)(?=\d)/gi, '$&\u200b');

/**
 * Like {@link defuseText} for Markdown, where GitHub also loads images, whose URLs can carry private code. It reads no mentions and numbers in code.
 *
 * A change in the source could turn the text after it into something else, so this changes the tree, and the printer escapes it.
 */
export function defuse(input: string): string {
  // GitHub takes 65,536 characters
  const text = input.slice(0, 30_000);
  const walk = (node: Nodes) => {
    if (node.type === 'html' || node.type === 'image' || node.type === 'imageReference') {
      const { start, end } = node.position!;
      const value = text.slice(start.offset, end.offset);
      Object.assign(node, { type: 'paragraph', children: [{ type: 'text', value }] });
    }
    if (node.type === 'text') node.value = defuseText(node.value);
    else if ('children' in node) node.children.forEach(walk);
  };
  const tree = markdown.parse(text);
  walk(tree);
  return markdown.stringify(tree).trimEnd();
}

/** for text that anyone can write, so a heading in it can't look like the request of a maintainer */
export const quote = (text: string) => `> ${text.replace(/\r\n?|\n/g, '\n> ')}`;

/** whether a Markdown text mentions `@fumadocs`. Quotes of others and code don't, nor do the packages of `@fumadocs/*`. */
export function mentions(text: string): boolean {
  const walk = (node: Nodes): boolean =>
    node.type === 'text'
      ? /(?<![\w/@])@fumadocs(?![\w/-])/i.test(node.value)
      : node.type !== 'blockquote' && 'children' in node && node.children.some(walk);
  return walk(markdown.parse(text));
}

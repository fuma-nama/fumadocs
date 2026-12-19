import type { Nodes } from 'mdast';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';

// aligned, a long cell makes every row as long, and the text too long for GitHub
const markdown = remark().use(remarkGfm, { tablePipeAlign: false });

/**
 * Keeps a plain text on GitHub, like a title or a commit message, from mentioning people and closing issues.
 *
 * @param allowed - the number of an issue that the text may name
 */
export const defuseText = (text: string, allowed?: string) =>
  text.replace(/@(?=\w)|(?:#|\bGH-)(?=(\d+))/gi, (match, number: string | undefined, at: number) =>
    // `owner/repo#12` is of another repository
    number && number === allowed && !/[\w.-]/.test(text[at - 1] ?? '') ? match : `${match}\u200b`,
  );

/**
 * Like {@link defuseText} for Markdown, where GitHub also loads images, whose URLs can carry private code. It reads no mentions and numbers in code.
 *
 * A change in the source could turn the text after it into something else, so this changes the tree, and the printer escapes it.
 */
export function defuse(input: string, allowed?: string): string {
  // GitHub takes 65,536 characters
  const text = input.slice(0, 30_000);
  const walk = (node: Nodes) => {
    if (node.type === 'html' || node.type === 'image' || node.type === 'imageReference') {
      const { start, end } = node.position!;
      const value = text.slice(start.offset, end.offset);
      Object.assign(node, { type: 'paragraph', children: [{ type: 'text', value }] });
    }
    if (node.type === 'text') node.value = defuseText(node.value, allowed);
    else if ('children' in node) node.children.forEach(walk);
  };
  const tree = markdown.parse(text);
  walk(tree);
  return markdown.stringify(tree).trimEnd();
}

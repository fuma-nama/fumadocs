import type { RootContent } from 'mdast';

export function separate(
  splitter: RegExp,
  nodes: RootContent[],
): [before: RootContent[], after: RootContent[]] | undefined {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];

    if (node.type !== 'text' && 'children' in node) {
      const result = separate(splitter, node.children);
      if (!result) continue;

      const before = nodes.slice(0, i);
      before.push({
        ...node,
        children: result[0],
      } as RootContent);

      const after = nodes.slice(i + 1);
      after.unshift({
        ...node,
        children: result[1],
      } as RootContent);

      return [before, after];
    }

    if (node.type === 'text') {
      const match = splitter.exec(node.value);
      if (!match) continue;
      const left = node.value.slice(0, match.index);
      const right = node.value.slice(match.index + match[0].length);

      const before = nodes.slice(0, i);
      before.push({
        type: 'text',
        value: left,
      });

      const after = nodes.slice(i + 1);
      if (right.length > 0) after.unshift({ type: 'text', value: right });

      return [before, after];
    }
  }
}

import { defineMdastPlugin } from 'satteri';
import { replaceNode } from './stringifier';

export interface RemarkMdxMermaidOptions {
  lang?: string;
}

export function remarkMdxMermaid({ lang = 'mermaid' }: RemarkMdxMermaidOptions = {}) {
  return defineMdastPlugin({
    name: 'remark-mdx-mermaid',
    code(node, ctx) {
      if (node.lang !== lang || !node.value) return;

      // the element is generated, its Markdown is the authored code block
      replaceNode(ctx, node, {
        type: 'mdxJsxFlowElement',
        name: 'Mermaid',
        attributes: [
          {
            type: 'mdxJsxAttribute',
            name: 'chart',
            value: node.value.trim(),
          },
        ],
        children: [],
      });
    },
  });
}

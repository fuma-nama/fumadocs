import type { Transformer } from 'unified';
import { isStaticOutput } from '../../../shared/show';
import { createCodeOutput, esmScope } from './utils';
import type { Nodes, Root } from 'mdast';
import { stringifyHeadingId } from '../../../shared/heading-id';

export interface LLMsOptions {
  /**
   * export name for output Markdown.
   *
   * @default _markdown
   */
  as?: string;

  /**
   * Explicit heading IDs in output.
   *
   * @default true
   */
  headingIds?: boolean;

  /**
   * Filter the elements to be included in the output:
   *
   * - `true`: include element & its children.
   * - `children-only`: exclude element but keep its children.
   * - `false`: exclude element & its children.
   *
   * ESM nodes are always excluded.
   */
  filterElement?: (node: Nodes) => boolean | 'children-only';

  /**
   * Form of the export:
   *
   * - `string`: the output Markdown, authored expressions keep their source.
   * - `function`: a component, render it with `renderToMarkdown` from `fumadocs-core/server`: JSX elements are kept
   *   as JSX, receiving their original props and resolving like in the content, a component can call `asMarkdown()`
   *   to define its own Markdown form.
   *
   * @defaultValue `function` for a content source that renders pages for props, otherwise `string`
   */
  output?: 'string' | 'function';

  /**
   * @internal output in file data
   */
  _data?: boolean;
}

/**
 * Generate Markdown for LLMs from the authored source, other plugins can edit it with
 * `replaceSource()` from `fumadocs-core/mdx-plugins/stringifier`.
 *
 * Authored expressions and the branches of `<show>` are rendered from code.
 */
export function remarkLLMs({
  as = '_markdown',
  headingIds = true,
  _data = false,
  output,
  filterElement,
}: LLMsOptions = {}): Transformer<Root, Root> {
  return (tree, file) => {
    const isStatic = isStaticOutput(file.data, output && output === 'string');
    const out = createCodeOutput(file, { target: 'markdown', isStatic });
    const { s } = out;

    const visit = (nodes: Nodes[]) => {
      for (const node of nodes) {
        const visibility = filterElement?.(node) ?? true;
        if (visibility === false) {
          s.replace(node, '');
          continue;
        }

        if ('children' in node) visit(node.children);
        if (visibility === 'children-only') {
          s.replace(node, (s) => s.inner(node));
        } else if (node.type === 'heading') {
          stringifyHeadingId(
            out,
            node,
            headingIds && (isStatic ? undefined : file.data._headingIds),
          );
        } else out.edit(node);
      }
    };

    visit(tree.children);
    const text = s.stringify(tree).trim();
    const value = text ? `${text}\n` : '';

    tree.children.unshift(
      out.esm(
        isStatic
          ? `export const ${as} = ${out.toConcat(value)};`
          : out.markdownCode(as, value, esmScope(tree)),
      ),
    );
    if (_data) file.data.markdown = out.toStatic(value);
  };
}

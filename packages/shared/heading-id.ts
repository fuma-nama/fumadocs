import { and, componentsCode, jsxComponents, type CodeNode, type CodeOutput } from './code-output';
import { showCondition } from './show';

/** a custom ID at the end of heading text, like `[#id]` */
export const headingIdRegex = /\s*\[#(?<slug>[^]+?)]\s*$/;

/**
 * Remove the `[!toc]` or `[toc]` marker of `rehypeToc` from the last text of a heading, like `rehypeToc` does: the
 * marker isn't part of the heading text.
 */
export function removeTocMarker(value: string): string {
  for (const tag of ['[!toc]', '[toc]']) {
    const idx = value.indexOf(tag);
    if (idx !== -1) return value.slice(0, idx).trimEnd() + value.slice(idx + tag.length);
  }
  return value;
}

/** the children of a heading without the `rehypeToc` marker in its last text */
export function withoutTocMarker<N extends CodeNode>(children: readonly N[]): readonly N[] {
  const last = children.at(-1);
  if (last?.type !== 'text' || typeof last.value !== 'string') return children;
  const value = removeTocMarker(last.value);
  return value === last.value ? children : [...children.slice(0, -1), { ...last, value }];
}

/** the code of the IDs from code, by the static ID of their heading: `remarkHeading` shares it in the data of a file */
export type HeadingIds = Record<string, string | undefined>;

/** the default runtime of ID code, function bodies read it from `arguments[0]` like the JSX runtime */
export const headingRuntime = 'fumadocs-core/mdx-plugins/remark-heading.runtime';

/**
 * The text of inline content as code, the items of an array of its parts: authored expressions are values, the
 * content of a branch of `<show>` is there when it shows. Like in React, only strings and numbers are text.
 *
 * @param onCode - called when a part is code
 */
export function textParts(nodes: readonly CodeNode[], onCode: () => void): string {
  let parts = '';
  for (const node of nodes) {
    const branch = showCondition(node);
    if (node.type === 'mdxTextExpression') {
      onCode();
      // in its own array, so an expression of comments is no part
      parts += `...[${node.value}\n],`;
    } else if (branch) {
      onCode();
      parts += `...((${branch}) ? [${textParts(node.children!, onCode)}] : []),`;
    } else if (node.children) parts += textParts(node.children, onCode);
    else if (typeof node.value === 'string') parts += `${JSON.stringify(node.value)},`;
  }
  return parts;
}

/**
 * IDs slugged when rendering, from the first heading that has an authored expression, or is in or around a branch of
 * `<show>`. The headings are slugged in document order, so only the ones that show count for duplicates.
 *
 * @param runtime - the module that the code imports `createHeadingIds()` from
 */
export function headingIdCode(runtime = headingRuntime) {
  const entries: string[] = [];
  let dynamic = false;
  const onCode = () => {
    dynamic = true;
  };

  return {
    /**
     * The code of the ID of the next heading in document order, when it renders from code.
     *
     * @param when - the conditions of the branches around the heading
     */
    next(nodes: readonly CodeNode[], when: string[]): string | undefined {
      const test = and(when);
      if (test) dynamic = true;
      const id = `_slug([${textParts(nodes, onCode)}])`;
      // a hidden heading keeps its place, the IDs are read by index
      entries.push(test ? `${test} ? ${id} : ""` : id);
      if (dynamic) return `_headingIds(props)[${entries.length - 1}]`;
    },
    /**
     * The ESM code that the IDs from code read. It declares the components of authored code, see
     * {@link componentsCode}: only strings and numbers are text, so the components don't have to be there.
     *
     * @param parse - parse a JSX expression
     */
    esm(parse: (code: string) => object, scope: () => ReadonlySet<string>): string | undefined {
      if (!dynamic) return;
      const list = `[${entries.join(', ')}]`;
      const declaration = componentsCode(
        jsxComponents(parse(list)),
        scope,
        'props.components ?? {}',
      );
      return `import { createHeadingIds as _createHeadingIds } from ${JSON.stringify(runtime)};\nexport const _headingIds = _createHeadingIds((props, _slug) => {\n${declaration}\nreturn ${list};\n});`;
    },
  };
}

/**
 * Write the ID of a heading in stringified Markdown, the one that `remarkHeading` gave it unless it has a custom ID.
 *
 * @param ids - the IDs from code, `false` removes custom IDs
 */
export function stringifyHeadingId<N extends CodeNode>(
  { s, expression }: CodeOutput<N>,
  node: N & { data?: unknown; children: readonly N[] },
  ids: HeadingIds | false | undefined,
): void {
  const start = s.range(node)?.start;
  // the content ends with its last child, before the closing sequence or underline
  const last: N | undefined = node.children[node.children.length - 1];
  const end = last && s.range(last)?.end;
  if (start === undefined || end === undefined) return;

  const marker = headingIdRegex.exec(s.source.slice(start, end));
  const id = (node.data as { hProperties?: { id?: string } } | undefined)?.hProperties?.id;
  if (ids === false) {
    if (marker) s.edit(start + marker.index, end, '', node);
  } else if (id != null && !marker) {
    const code = ids?.[id];
    s.edit(end, end, ` [#${code ? expression(code, id) : id}]`, node);
  }
}

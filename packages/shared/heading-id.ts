import { and, componentsCode, jsxComponents, type CodeNode, type CodeOutput } from './code-output';
import { showCondition } from './show';

/** a custom ID at the end of heading text, like `[#id]` */
export const headingIdRegex = /\s*\[#(?<slug>[^]+?)]\s*$/;

/** a heading as hooks read it, the first plugin that reads a heading applies the hooks */
export interface HeadingHookContext<N> {
  /** the properties of its element */
  properties: Record<string, unknown>;
  /** the text of a text node, with the edits of the hooks */
  text: (node: N) => string;
  /** edit a text node, search records see the edit and the Markdown keeps the authored text */
  setText: (node: N, value: string) => void;
}

/**
 * Read the syntax of a plugin in a heading, like `[!toc]`. A plugin registers it in the `headingHooks` of the
 * processor data (unified) or the document data (Sätteri) before the plugins run, so the order of plugins doesn't
 * matter. A heading can be read again with its syntax removed: a hook skips the headings it marked.
 */
export type HeadingHook<N> = (heading: N, ctx: HeadingHookContext<N>) => void;

/** how a tree is edited */
export interface HeadingEditor<N> {
  /** the properties of the element, when the heading is read first */
  properties: Record<string, unknown>;
  /** set the value of a text node */
  set: (node: N, value: string) => void;
  /** replace the Markdown of a text node in search records */
  searchSource: (node: N, text: () => string) => void;
  /** after the hooks */
  done?: () => void;
}

const headings = new WeakMap<object, HeadingHookContext<never>>();

/** apply the hooks to a heading once, whichever plugin reads it first */
export function applyHeadingHooks<N extends object>(
  heading: N,
  hooks: readonly HeadingHook<N>[] = [],
  editor: HeadingEditor<N>,
): HeadingHookContext<N> {
  let ctx = headings.get(heading) as HeadingHookContext<N> | undefined;
  if (ctx) return ctx;

  const texts = new Map<N, string>();
  ctx = {
    properties: editor.properties,
    text: (node) => texts.get(node) ?? (node as { value: string }).value,
    setText(node, value) {
      if (!texts.has(node)) editor.searchSource(node, () => texts.get(node)!);
      texts.set(node, value);
      editor.set(node, value);
    },
  };
  headings.set(heading, ctx as HeadingHookContext<never>);
  for (const hook of hooks) hook(heading, ctx);
  editor.done?.();
  return ctx;
}

/**
 * A copy of a heading after the hooks, to get its ID outside of a compilation. The heading stays unread, so the
 * compilation still applies the hooks to it.
 */
export function readHeadingCopy<H extends object, N extends object>(
  heading: H,
  hooks: readonly HeadingHook<N>[] | undefined,
  properties: Record<string, unknown> = {},
): H {
  // hooks edit text at any depth, like inside bold or a link
  const copy = copyNodes(heading);
  applyHeadingHooks<N>(copy as unknown as N, hooks, {
    properties,
    set: (node, value) => {
      (node as { value: string }).value = value;
    },
    searchSource: () => {},
  });
  return copy;
}

/** a node and its descendants as new objects, their other fields are shared */
function copyNodes<T extends object>(node: T): T {
  const copy = { ...node } as T & { children?: object[] };
  if (copy.children) copy.children = copy.children.map(copyNodes);
  return copy;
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

import type { Heading, Nodes, Root, RootContent } from 'mdast';
import { valueToEstree } from 'estree-util-value-to-estree';
import type { Expression, Program } from 'estree-jsx';
import type { MdxJsxFlowElement, MdxJsxTextElement, MdxjsEsm } from 'mdast-util-mdx';
import { Parser } from 'acorn';
import acornJsx from 'acorn-jsx';
import type Hast from 'hast';
import type { VFile } from 'vfile';
import type { Processor } from 'unified';
import { createStringifier, replaceSource } from './stringifier';
import { applyHeadingHooks, type HeadingHookContext } from '../../../shared/heading-id';
import {
  createCodeOutput as createSharedCodeOutput,
  moduleScope,
  type CodeOutputOptions,
} from '../../../shared/code-output';

export function isJsxElement(node: Nodes): node is MdxJsxFlowElement | MdxJsxTextElement {
  return node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement';
}

/**
 * Visit a tree in document order, returning `skip` skips the children of a node. Unlike `unist-util-visit`, it doesn't
 * look up the index of each node in its parent, which is quadratic on wide trees.
 */
export function walk<N extends { type: string; children?: N[] }>(
  node: N,
  visitor: (
    node: N,
    index: number | undefined,
    parent: { children: N[] } | undefined,
  ) => 'skip' | void,
  index?: number,
  parent?: { children: N[] },
): void {
  if (visitor(node, index, parent) === 'skip' || !node.children) return;
  for (let i = 0; i < node.children.length; i++)
    walk(node.children[i], visitor, i, node as { children: N[] });
}

export function flattenNode(node: RootContent): string {
  if ('children' in node) return node.children.map(flattenNode).join('');

  if ('value' in node && typeof node.value === 'string') return node.value;

  return '';
}
export function flattenNodeHast(node: Hast.RootContent): string {
  if ('children' in node) {
    return node.children.map(flattenNodeHast).join('');
  }

  return 'value' in node && typeof node.value === 'string' ? node.value : '';
}

export function toMdxExport(name: string, value: unknown): MdxjsEsm {
  return toEsm(`export let ${name} = _fumadocs0;`, [valueToEstree(value)]);
}

/** a heading after the `headingHooks` of the processor */
export function readHeading(
  heading: Heading,
  processor: Processor,
  file: VFile,
): HeadingHookContext<Nodes> {
  return applyHeadingHooks<Nodes>(heading, processor.data().headingHooks, {
    properties: ((heading.data ||= {}).hProperties ||= {}),
    set: (node, value) => {
      (node as { value: string }).value = value;
    },
    searchSource: (node, text) => replaceSource(file, node, text, 'search'),
  });
}

const parser = Parser.extend(acornJsx());
const placeholderRegex = /^_fumadocs(\d+)$/;

export function parse(code: string): Program {
  return parser.parse(code, { ecmaVersion: 'latest', sourceType: 'module' }) as Program;
}

/** the code of an ESM block, the identifiers `_fumadocs<index>` are the expressions */
export function toEsm(code: string, expressions: Expression[] = []): MdxjsEsm {
  const estree = parse(code);
  if (expressions.length > 0) fill(estree, expressions);
  return { type: 'mdxjsEsm', value: '', data: { estree } };
}

function fill(node: object, expressions: Expression[]) {
  const record = node as Record<string, { type?: string; name?: string } | null>;
  for (const key in record) {
    const value = record[key];
    if (typeof value !== 'object' || value === null) continue;
    const match = value.type === 'Identifier' && placeholderRegex.exec(value.name!);
    if (match) record[key] = expressions[Number(match[1])];
    else fill(value, expressions);
  }
}

/** the value of a JSX attribute from code, a given expression of the code skips the parser */
export function toAttributeValue(code: string, expression?: Expression) {
  const estree: Program = expression
    ? { type: 'Program', sourceType: 'module', body: [{ type: 'ExpressionStatement', expression }] }
    : parse(code);
  return { type: 'mdxJsxAttributeValueExpression' as const, value: code, data: { estree } };
}

/** the shared code output, on the stringifier of mdast: estree expressions of replacements go in by placeholders */
export function createCodeOutput(
  file: VFile,
  options: Pick<CodeOutputOptions<Nodes>, 'target' | 'isStatic' | 'keep'>,
) {
  const expressions: Expression[] = [];
  const out = createSharedCodeOutput<Nodes>({
    ...options,
    stringifier: (expression) =>
      createStringifier(file, options.target, (value, fallback) =>
        expression(`_fumadocs${expressions.push(value) - 1}`, fallback),
      ),
    parse,
    // strings skip the parser
    literal: (value) => `_fumadocs${expressions.push({ type: 'Literal', value }) - 1}`,
  });
  return Object.assign(out, { esm: (code: string) => toEsm(code, expressions) });
}

/** read the names declared by the ESM of a document, wherever its nodes are (like in the content of includes) */
export function esmScope(tree: Root): () => Set<string> {
  return () => {
    const scope = new Set<string>();
    walk<Nodes>(tree, (node) => {
      if (node.type === 'mdxjsEsm' && node.data?.estree) moduleScope(node.data.estree.body, scope);
    });
    return scope;
  };
}

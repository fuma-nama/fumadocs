import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import { readFile } from 'node:fs/promises';
import Slugger from 'github-slugger';
import { defineMdastPlugin, markdownToMdast, mdxToMdast } from 'satteri';
import type { MdastNode, MdastPluginDefinition, MdastVisitorContext, Features } from 'satteri';
import { frontmatter } from 'fumadocs-core/content/md/frontmatter';
import { extractCodeRegion } from 'fumadocs-core/mdx-plugins/remark-include';
import { embedSource } from '@/stringifier';
import { defaultFeatures, flattenNode } from '@/utils';
import { headingIdRegex, headingSource } from '../../shared/heading-id';
import type { Code, Heading, PhrasingContent, RootContent } from 'mdast';

export interface RemarkIncludeOptions {
  /**
   * Base directory for includes with the `cwd` attribute, and the fallback
   * when the document has no `fileURL`.
   *
   * @defaultValue process.cwd()
   */
  cwd?: string;
}

/** structural stand-in for JSX elements & directives, which all carry a `name` */
interface IncludeNode {
  type: string;
  name?: string | null;
  attributes?: unknown;
  children?: unknown;
  position?: { start: { line: number; offset?: number }; end: { offset?: number } };
}

interface IncludeState {
  ctx: MdastVisitorContext;
  /** open files, from the entry document to the innermost include */
  stack: string[];
  /** the directory that relative paths are resolved from */
  dir: string;
  cwd: string;
}

const INCLUDE_TYPES = new Set([
  'mdxJsxFlowElement',
  'mdxJsxTextElement',
  'containerDirective',
  'leafDirective',
  'textDirective',
]);

const PARSE_FEATURES: Features = { ...defaultFeatures, headingAttributes: true };

/**
 * Sätteri port of fumadocs-mdx's `remark-include`: embed other documents with
 * `<include>./file.mdx</include>` (or the `:::include` / `::include`
 * directives), sections with `<include heading="Usage">./file.mdx</include>`
 * or by ID with `<include>./file.mdx#section</include>`, and
 * non-markdown files as code blocks — with VS Code-style `#region` extraction.
 *
 * Nested includes are resolved recursively, relative to the file they appear in.
 */
export function remarkInclude({
  cwd = process.cwd(),
}: RemarkIncludeOptions = {}): MdastPluginDefinition {
  async function include(node: IncludeNode, target: IncludeNode, ctx: MdastVisitorContext) {
    const filePath = ctx.fileURL ? fileURLToPath(ctx.fileURL) : undefined;
    const content = await embed(node, target, {
      ctx,
      stack: filePath ? [filePath] : [],
      dir: filePath ? path.dirname(filePath) : cwd,
      cwd,
    });
    if (content) ctx.replaceNode(target as never, content as MdastNode[]);
  }

  async function visit(node: IncludeNode, ctx: MdastVisitorContext) {
    if (node.name === 'include') await include(node, node, ctx);
  }

  async function visitInline(node: IncludeNode, ctx: MdastVisitorContext) {
    if (node.name !== 'include') return;
    // the replacement is block content: replace the wrapping paragraph
    const parent = ctx.parent(node as never);
    await include(node, parent?.type === 'paragraph' ? parent : node, ctx);
  }

  return defineMdastPlugin({
    name: 'remark-include',
    mdxJsxFlowElement: visit,
    containerDirective: visit,
    leafDirective: visit,
    mdxJsxTextElement: visitInline,
    textDirective: visitInline,
  }) as MdastPluginDefinition;
}

/** the content that `node` includes, its source is embedded in place of `target` */
async function embed(
  node: IncludeNode,
  target: IncludeNode,
  { ctx, stack, dir, cwd }: IncludeState,
): Promise<RootContent[] | undefined> {
  const specifier = flattenNode(node as MdastNode).trim();
  if (!specifier) return;

  const attributes = parseElementAttributes(node);
  const { file, section } = parseSpecifier(specifier);
  const targetPath = path.resolve('cwd' in attributes ? cwd : dir, file);

  // before reading, so a missing file is watched too
  ctx.data._compiler?.addDependency(targetPath);
  let content: string;
  try {
    content = await readFile(targetPath, 'utf-8');
  } catch (e) {
    const from = stack.at(-1);
    throw new Error(
      `failed to read file ${targetPath}${from ? ` (included from ${from})` : ''}\n${e instanceof Error ? e.message : String(e)}`,
      { cause: e },
    );
  }

  const ext = path.extname(targetPath);
  if (attributes.lang || (ext !== '.md' && ext !== '.mdx')) {
    const lang = attributes.lang ?? ext.slice(1);
    const { meta } = attributes;
    const value = section ? extractCodeRegion(content, section) : content.replace(/\r?\n$/, '');
    if (value === undefined) throw new Error(`Region "${section}" not found in ${targetPath}`);

    let fence = '```';
    while (value.includes(fence)) fence += '`';
    const source = `${fence}${lang}${meta ? ` ${meta}` : ''}\n${value}\n${fence}`;
    const code: Code = { type: 'code', lang, meta, value };
    code.data = { position: { start: { offset: 0 }, end: { offset: source.length } } } as object;
    embedSource(ctx, target, source, [code]);
    return [code];
  }

  if (stack.includes(targetPath))
    throw new Error(`Circular include detected: ${[...stack, targetPath].join(' -> ')}`);

  const { heading } = attributes;
  const source = frontmatter(content).content;
  let nodes: RootContent[] | undefined = parseTree(
    source,
    ext,
    ctx.data._features ?? PARSE_FEATURES,
  ).children;
  if (section || heading) nodes = extractSection(nodes, section, heading, source);
  if (!nodes)
    throw new Error(
      heading
        ? `Cannot find heading "${heading}" in ${targetPath}`
        : `Cannot find section ${section} in ${targetPath}, make sure you have encapsulated the section in a <section id="${section}"> tag, or a :::section directive with remark-directive configured.`,
    );

  embedSource(ctx, target, source, nodes);
  await embedNested(nodes as IncludeNode[], {
    ctx,
    stack: [...stack, targetPath],
    dir: path.dirname(targetPath),
    cwd,
  });
  return nodes;
}

const isInclude = (node: IncludeNode) => INCLUDE_TYPES.has(node.type) && node.name === 'include';

/** the visitors only see the includes of the entry document, replace the ones in included content */
async function embedNested(nodes: IncludeNode[], state: IncludeState): Promise<void> {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const children = node.children as IncludeNode[] | undefined;
    const target =
      node.type === 'paragraph' ? children!.find(isInclude) : isInclude(node) ? node : undefined;
    if (target) {
      const content = await embed(target, node, state);
      if (content) {
        nodes.splice(i, 1, ...(content as IncludeNode[]));
        i += content.length - 1;
      }
    } else if (children) await embedNested(children, state);
  }
}

function parseTree(source: string, ext: string, features: Features) {
  const parse = ext === '.mdx' ? mdxToMdast : markdownToMdast;
  return parse(source, { features }) as { children: RootContent[] };
}

function parseElementAttributes(element: IncludeNode): Record<string, string | null | undefined> {
  if (!element.attributes) return {};
  if (Array.isArray(element.attributes)) {
    const attributes: Record<string, string | null> = {};
    for (const attr of element.attributes) {
      if (
        attr.type === 'mdxJsxAttribute' &&
        (typeof attr.value === 'string' || attr.value === null)
      ) {
        attributes[attr.name] = attr.value;
      }
    }
    return attributes;
  }

  return element.attributes as Record<string, string | null | undefined>;
}

function parseSpecifier(specifier: string): { file: string; section?: string } {
  const idx = specifier.lastIndexOf('#');
  if (idx === -1) return { file: specifier };
  return { file: specifier.slice(0, idx), section: specifier.slice(idx + 1) };
}

/** the ID of the authored text of a heading, or its custom ID */
function headingId(node: Heading, slugger: Slugger): string {
  const text = flattenNode(node);
  const custom =
    (node.data as { hProperties?: { id?: string } } | undefined)?.hProperties?.id ||
    headingIdRegex.exec(text)?.[1];
  const id = slugger.slug(custom || text);
  return custom || id;
}

function findSectionElement(nodes: IncludeNode[], section: string): IncludeNode | undefined {
  for (const node of nodes) {
    if (
      (node.type === 'mdxJsxFlowElement' || node.type === 'containerDirective') &&
      node.name === 'section' &&
      parseElementAttributes(node).id === section
    ) {
      return node;
    }

    if (Array.isArray(node.children)) {
      const found = findSectionElement(node.children as IncludeNode[], section);
      if (found) return found;
    }
  }
}

/** the content under a heading by its source, or without `heading`, by the ID of a heading or `<section id>` element */
function extractSection(
  children: RootContent[],
  section: string | undefined,
  heading: string | null | undefined,
  source: string,
): RootContent[] | undefined {
  const element = section && !heading && findSectionElement(children as IncludeNode[], section);
  if (element) {
    const nodes = element.children as RootContent[];
    // the content on the line of its tag is inline
    return element.type !== 'containerDirective' &&
      nodes[0]?.position?.start.line === element.position?.start.line
      ? [{ type: 'paragraph', children: nodes as PhrasingContent[] }]
      : nodes;
  }

  const slugger = new Slugger();
  return findHeadingSection(children, (node) =>
    heading ? headingSource(source, node) === heading : headingId(node, slugger) === section,
  );
}

/** the matched heading & the content under it, without leaving its container (e.g. `<Step>`) */
function findHeadingSection(
  nodes: RootContent[],
  matches: (heading: Heading) => boolean,
): RootContent[] | undefined {
  for (const [i, node] of nodes.entries()) {
    if (node.type === 'heading') {
      if (!matches(node)) continue;
      // a section ends at the next heading of the same or a higher level
      const end = nodes.findIndex(
        (next, j) => j > i && next.type === 'heading' && next.depth <= node.depth,
      );
      return nodes.slice(i, end === -1 ? undefined : end);
    }

    const found = 'children' in node && findHeadingSection(node.children, matches);
    if (found) return found;
  }
}

import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import { readFile } from 'node:fs/promises';
import Slugger from 'github-slugger';
import { defineMdastPlugin, markdownToMdast, mdxToMdast } from 'satteri';
import type { MdastNode, MdastPluginDefinition, MdastVisitorContext, Features } from 'satteri';
import { frontmatter } from 'fumadocs-core/content/md/frontmatter';
import { extractCodeRegion } from 'fumadocs-core/mdx-plugins/remark-include';
import { embedSource, replaceNode } from '@/stringifier';
import { flattenNode } from '@/utils';
import { headingIdRegex, readHeadingCopy, type HeadingHook } from '../../shared/heading-id';
import type { Code, Heading, RootContent } from 'mdast';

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
  position?: { start: { offset?: number }; end: { offset?: number } };
}

interface IncludeState {
  cwd: string;
  /** the parse features of the document */
  features: Features;
  addDependency: (file: string) => void;
  /** the `headingHooks` of the document */
  headingHooks?: HeadingHook<MdastNode>[];
  /** open files, from the entry document to the innermost include */
  stack: string[];
}

const INCLUDE_TYPES = new Set([
  'mdxJsxFlowElement',
  'mdxJsxTextElement',
  'containerDirective',
  'leafDirective',
  'textDirective',
]);

const PARSE_FEATURES = { gfm: true, directive: true, headingAttributes: true };

/**
 * Sätteri port of fumadocs-mdx's `remark-include`: embed other documents with
 * `<include>./file.mdx</include>` (or the `:::include` / `::include`
 * directives), sections with `<include>./file.mdx#section</include>`, and
 * non-markdown files as code blocks — with VS Code-style `#region` extraction.
 *
 * Nested includes are resolved recursively, relative to the file they appear in.
 */
export function remarkInclude({ cwd }: RemarkIncludeOptions = {}): MdastPluginDefinition {
  async function visit(node: IncludeNode, ctx: MdastVisitorContext) {
    if (node.name === 'include') await include(node, node, ctx, cwd);
  }

  async function visitInline(node: IncludeNode, ctx: MdastVisitorContext) {
    if (node.name !== 'include') return;
    // the replacement is block content: replace the wrapping paragraph
    const parent = ctx.parent(node as never);
    await include(node, parent?.type === 'paragraph' ? parent : node, ctx, cwd);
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

/** replace `target` with the content `node` includes */
async function include(
  node: IncludeNode,
  target: IncludeNode,
  ctx: MdastVisitorContext,
  cwdOption?: string,
): Promise<void> {
  const specifier = ctx.textContent(node as never).trim();
  if (!specifier) return;

  const attributes = parseElementAttributes(node);
  const { file: relativePath, section } = parseSpecifier(specifier);
  const filePath = ctx.fileURL ? fileURLToPath(ctx.fileURL) : undefined;
  const cwd = cwdOption ?? process.cwd();
  const baseDir = 'cwd' in attributes || !filePath ? cwd : path.dirname(filePath);
  const targetPath = path.resolve(baseDir, relativePath);

  const state: IncludeState = {
    cwd,
    features: ctx.data._features ?? PARSE_FEATURES,
    addDependency: (file) => ctx.data._compiler?.addDependency(file),
    headingHooks: ctx.data.headingHooks,
    stack: filePath ? [filePath] : [],
  };

  if (isCodeInclude(targetPath, attributes)) {
    const code = await readCodeInclude(targetPath, section, attributes, state);
    replaceNode(ctx, target as never, code, toCodeFence(code));
    return;
  }

  const { source, content } = await readMarkdownInclude(targetPath, section, state);
  embedSource(ctx, target, source, content);
  ctx.replaceNode(target as never, content as MdastNode[]);
}

function isCodeInclude(targetPath: string, attributes: Record<string, string | null | undefined>) {
  if (attributes.lang) return true;
  const ext = path.extname(targetPath);
  return ext !== '.md' && ext !== '.mdx';
}

async function readCodeInclude(
  targetPath: string,
  section: string | undefined,
  attributes: Record<string, string | null | undefined>,
  state: IncludeState,
): Promise<Code> {
  const content = await readInclude(targetPath, state);
  const value = section ? extractCodeRegion(content, section.trim()) : content;
  if (value === undefined) throw new Error(`Region "${section}" not found in ${targetPath}`);

  return {
    type: 'code',
    lang: attributes.lang ?? path.extname(targetPath).slice(1),
    meta: attributes.meta ?? undefined,
    value,
  };
}

/** the source of a Markdown include and its content, parsed like the document */
async function readMarkdownInclude(
  targetPath: string,
  section: string | undefined,
  state: IncludeState,
): Promise<{ source: string; content: RootContent[] }> {
  if (state.stack.includes(targetPath)) {
    throw new Error(`Circular include detected: ${[...state.stack, targetPath].join(' -> ')}`);
  }

  const content = await readInclude(targetPath, state);
  const body = frontmatter(content).content;
  const ext = path.extname(targetPath);

  let raw: string;
  if (section) {
    const tree = parseTree(body, ext, PARSE_FEATURES);
    // the authored text comes first, so an include like `#1-install` of the step `1. Install` keeps its section
    const extracted =
      extractSectionRaw(tree.children, section, body) ??
      extractSectionRaw(tree.children, section, body, state.headingHooks ?? []);
    if (extracted === undefined) {
      throw new Error(
        `Cannot find section ${section} in ${targetPath}, make sure you have encapsulated the section in a <section id="${section}"> tag, or a :::section directive with remark-directive configured.`,
      );
    }
    raw = extracted;
  } else {
    raw = body.replace(/^\s*\n/, '').trimEnd();
  }

  state.stack.push(targetPath);
  try {
    return await expandNestedIncludes(raw, targetPath, state);
  } finally {
    state.stack.pop();
  }
}

async function readInclude(file: string, state: IncludeState): Promise<string> {
  state.addDependency(file);
  try {
    return await readFile(file, 'utf-8');
  } catch (e) {
    const from = state.stack.at(-1);
    throw new Error(
      `failed to read file ${file}${from ? ` (included from ${from})` : ''}\n${e instanceof Error ? e.message : String(e)}`,
      { cause: e },
    );
  }
}

/**
 * The visitor pass only sees the entry document, so includes inside included
 * content must be expanded here: parse the content, then splice each nested
 * include's replacement text over its source span (back to front, so earlier
 * offsets stay valid).
 */
async function expandNestedIncludes(
  text: string,
  file: string,
  state: IncludeState,
): Promise<{ source: string; content: RootContent[] }> {
  const ext = path.extname(file);
  const tree = parseTree(text, ext, state.features);
  const targets: { node: IncludeNode; start: number; end: number }[] = [];
  collectIncludes(tree.children as IncludeNode[], targets);
  if (targets.length === 0) return { source: text, content: tree.children };

  let out = text;
  for (let i = targets.length - 1; i >= 0; i--) {
    const target = targets[i]!;
    const replacement = await resolveNestedInclude(target.node, file, state);
    if (replacement === undefined) continue;
    out = out.slice(0, target.start) + replacement + out.slice(target.end);
  }
  return { source: out, content: parseTree(out, ext, state.features).children };
}

function collectIncludes(
  nodes: IncludeNode[],
  targets: { node: IncludeNode; start: number; end: number }[],
) {
  for (const node of nodes) {
    if (INCLUDE_TYPES.has(node.type) && node.name === 'include') {
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (start !== undefined && end !== undefined) targets.push({ node, start, end });
      continue;
    }

    if (Array.isArray(node.children)) {
      collectIncludes(node.children as IncludeNode[], targets);
    }
  }
}

async function resolveNestedInclude(
  node: IncludeNode,
  fromFile: string,
  state: IncludeState,
): Promise<string | undefined> {
  const specifier = flattenNode(node as MdastNode).trim();
  if (!specifier) return;

  const attributes = parseElementAttributes(node);
  const { file: relativePath, section } = parseSpecifier(specifier);
  const baseDir = 'cwd' in attributes ? state.cwd : path.dirname(fromFile);
  const targetPath = path.resolve(baseDir, relativePath);

  if (isCodeInclude(targetPath, attributes)) {
    return toCodeFence(await readCodeInclude(targetPath, section, attributes, state));
  }

  return (await readMarkdownInclude(targetPath, section, state)).source;
}

function toCodeFence(code: Code): string {
  const longestRun = (code.value.match(/`+/g) ?? []).reduce((max, run) => {
    return Math.max(max, run.length);
  }, 2);
  const fence = '`'.repeat(longestRun + 1);
  const info = [code.lang ?? '', code.meta ?? ''].filter(Boolean).join(' ');
  return `${fence}${info}\n${code.value.replace(/\r?\n$/, '')}\n${fence}`;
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

function sliceByPosition(source: string, start?: number, end?: number) {
  if (start === undefined || end === undefined) return undefined;
  return source.slice(start, end);
}

/**
 * the ID of a heading
 *
 * @param hooks - the `headingHooks`, for the ID `remarkHeading` gives it on the page. Without them, the ID of its
 *   authored text
 */
function headingId(node: Heading, slugger: Slugger, hooks?: HeadingHook<MdastNode>[]): string {
  const properties: { id?: string } = {
    ...(node.data as { hProperties?: { id?: string } } | undefined)?.hProperties,
  };
  const read = hooks ? readHeadingCopy(node, hooks, properties) : node;
  // like in `remarkHeading`, only the edits that hooks make to direct text are in the ID
  const children = node.children.map((child, i) =>
    child.type === 'text' ? read.children[i]! : child,
  );
  const text = flattenNode({ ...node, children });
  const last = children.at(-1);
  // `remarkHeading` takes `[#id]` of the last text before `properties.id`
  const custom = hooks
    ? (last?.type === 'text' ? headingIdRegex.exec(last.value)?.[1] : undefined) || properties.id
    : properties.id || headingIdRegex.exec(text)?.[1];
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

function extractSectionRaw(
  children: RootContent[],
  section: string,
  source: string,
  hooks?: HeadingHook<MdastNode>[],
): string | undefined {
  const element = findSectionElement(children as IncludeNode[], section);
  if (element) {
    const kids = (element.children ?? []) as RootContent[];
    if (kids.length === 0) return '';
    return sliceByPosition(
      source,
      kids[0]?.position?.start.offset,
      kids[kids.length - 1]?.position?.end.offset,
    );
  }

  const slugger = new Slugger();
  let capturing = false;
  let depth = 0;
  let start: number | undefined;
  let end: number | undefined;

  for (const node of children) {
    if (node.type === 'heading') {
      // a section ends at the next heading of the same or a higher level
      if (capturing && node.depth > depth) {
        end = node.position?.end.offset ?? end;
        continue;
      }
      if (capturing) break;
      if (headingId(node, slugger, hooks) === section) {
        capturing = true;
        depth = node.depth;
        start = node.position?.start.offset;
        // a section may consist of the heading alone
        end = node.position?.end.offset;
      }
      continue;
    }

    if (capturing) end = node.position?.end.offset ?? end;
  }

  return sliceByPosition(source, start, end);
}

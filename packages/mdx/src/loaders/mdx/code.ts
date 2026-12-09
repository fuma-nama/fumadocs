import { statSync } from 'node:fs';
import { parse, stripTypes } from '@fumari/oxc-wasm';
import type { ImportDeclaration, Statement } from '@oxc-project/types';
import type { Program } from 'estree-jsx';
import { buildJsx } from 'estree-util-build-jsx';
import { toJs } from 'estree-util-to-js';
import { valueToEstree } from 'estree-util-value-to-estree';
import type { Core } from '@/core';
import type { DocCollectionItem } from '@/macro/eval';
import { parseMDX, type BuildMDXOptions, type ParseMDXOptions } from '@/loaders/mdx/build';
import { frontmatterModule, hasFrontmatterCode } from '../../../../shared/frontmatter-code';

/** compile TypeScript and JSX into JavaScript, for code in the output */
export function compileCode(code: string, lang: 'ts' | 'tsx'): string {
  const program = parse(stripTypes(code, lang), 'jsx') as Program;
  buildJsx(program, { runtime: 'automatic' });
  return toJs(program).value;
}

/** the code of a value in data, it keeps values that JSON can't hold, like `Date` */
export function valueCode(value: unknown): string {
  return toJs(valueToEstree(value) as never).value;
}

export function mtime(file: string): number {
  return statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? -1;
}

/**
 * The modification times of the files that a run read, to reuse the run until they change. A file modified after the
 * run started may have been read before the change, its time is `NaN` so it never matches. A time over a second in the
 * future, like from another clock, is kept.
 */
export function stamp(files: Iterable<string>, started: number): [string, number][] {
  return Array.from(files, (file) => {
    const time = mtime(file);
    return [file, time < started || time > Date.now() + 1000 ? time : NaN];
  });
}

/**
 * The frontmatter in the code of a page, `export const frontmatter = {...}`, from the ESM that the compiler of the page
 * parses: a function of the params of a page as `props`, with the imports it reads and the statements before it in its
 * ESM block. `content` is the page without it, with the same lines.
 */
export async function frontmatterCode(
  core: Core,
  collection: DocCollectionItem | undefined,
  options: ParseMDXOptions & Pick<BuildMDXOptions, 'filePath'>,
) {
  const { filePath, source } = options;
  if (!filePath.endsWith('.mdx') || !hasFrontmatterCode(source)) return;
  const tree = await parseMDX(core, collection, options);
  const blocks: { offset: number; value: string; statements: Statement[] }[] = [];
  const imports: [ImportDeclaration, string][] = [];
  for (const node of tree.children) {
    if (node.type !== 'mdxjsEsm') continue;
    const { value } = node;
    const statements = parse(value, 'tsx').body;
    for (const statement of statements)
      if (statement.type === 'ImportDeclaration')
        imports.push([statement, value.slice(statement.start, statement.end)]);
    blocks.push({ offset: node.position!.start.offset!, value, statements });
  }

  for (const { offset, value, statements } of blocks) {
    const frontmatter = frontmatterModule(value, statements, imports);
    if (!frontmatter) continue;
    const start = offset + frontmatter.remove[0];
    const end = offset + frontmatter.remove[1];
    return {
      ...frontmatter,
      content:
        source.slice(0, start) + source.slice(start, end).replace(/[^\n]/g, '') + source.slice(end),
    };
  }
}

/** the code of the frontmatter export, with the members of its frontmatter in code */
export function frontmatterValue(data: Record<string, unknown>, members?: string): string {
  return members ? `{ ...${valueCode(data)}, ${members} }` : valueCode(data);
}

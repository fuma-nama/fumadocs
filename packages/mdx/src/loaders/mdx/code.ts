import path from 'node:path';
import { statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { compileFunction } from 'node:vm';
import { buildSync } from 'esbuild';
import { parse } from '@fumari/oxc-wasm';
import type { ImportDeclaration, Statement } from '@oxc-project/types';
import type { Params } from 'fumadocs-core/source';
import type { Core } from '@/core';
import type { DocCollectionItem } from '@/config/build';
import { parseMDX, type BuildMDXOptions, type ParseMDXOptions } from '@/loaders/mdx/build';
import { frontmatterModule, hasFrontmatterCode } from '../../../../shared/frontmatter-code';

/** the last run of each module: its code, the modification times of the files it read, its exports */
const modules = new Map<
  string,
  { contents: string; inputs: [string, number][]; exports: Record<string, unknown> }
>();

/**
 * Run a module in code synchronously, like a meta file in TypeScript. Every page of a dynamic folder reads its meta
 * file, it runs again only when it or a file it reads changes.
 */
export function runModule(
  file: string,
  contents: string,
  addDependency: (file: string) => void,
): Record<string, unknown> {
  const cached = modules.get(file);
  if (
    cached?.contents === contents &&
    cached.inputs.every(([input, time]) => mtime(input) === time)
  ) {
    for (const [input] of cached.inputs) addDependency(input);
    return cached.exports;
  }

  const { outputFiles, metafile } = buildSync({
    stdin: {
      contents,
      sourcefile: file,
      resolveDir: path.dirname(file),
      loader: file.endsWith('.mdx') ? 'tsx' : 'ts',
    },
    bundle: true,
    format: 'cjs',
    platform: 'node',
    packages: 'external',
    write: false,
    metafile: true,
  });
  const inputs: [string, number][] = [];
  for (const input in metafile.inputs) {
    if (input.startsWith('<')) continue;
    const resolved = path.resolve(input);
    addDependency(resolved);
    inputs.push([resolved, mtime(resolved)]);
  }
  const module = { exports: {} as Record<string, unknown> };
  compileFunction(outputFiles[0].text, ['module', 'exports', 'require'], { filename: file })(
    module,
    module.exports,
    createRequire(file),
  );
  modules.set(file, { contents, inputs, exports: module.exports });
  return module.exports;
}

function mtime(file: string): number {
  return statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? -1;
}

/**
 * The frontmatter in the code of a page, `export const frontmatter = {...}`, from the ESM that the compiler of the page
 * parses. It runs at build time with the imports it reads, the statements before it in its ESM block and the params of a
 * page as `props`, the content no longer has it.
 */
export async function frontmatterCode(
  core: Core,
  collection: DocCollectionItem | undefined,
  options: ParseMDXOptions & Pick<BuildMDXOptions, 'filePath'>,
) {
  const { filePath, source: content } = options;
  if (!filePath.endsWith('.mdx') || !hasFrontmatterCode(content)) return;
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
      // the lines stay, for the line numbers of errors
      content:
        content.slice(0, start) +
        content.slice(start, end).replace(/[^\n]/g, '') +
        content.slice(end),
      /** compile it into a function of the params */
      compile(addDependency: (file: string) => void): (params?: Params) => Record<string, unknown> {
        return runModule(filePath, frontmatter.module, addDependency).frontmatter as never;
      },
    };
  }
}

/**
 * The frontmatter of a page, validated: the YAML with its frontmatter in code. A dynamic file has the frontmatter in
 * code of each params in `_frontmatterAt`.
 *
 * @param listed - whether to run the frontmatter in code of a dynamic file
 */
export async function resolveFrontmatter({
  code,
  yaml,
  staticParams,
  validate,
  addDependency,
  listed = true,
}: {
  code: Awaited<ReturnType<typeof frontmatterCode>>;
  yaml: Record<string, unknown>;
  staticParams: Params[] | undefined;
  validate: (data: Record<string, unknown>) => unknown;
  addDependency: (file: string) => void;
  listed?: boolean;
}): Promise<Record<string, unknown>> {
  if (!code || !staticParams) {
    const data = code ? { ...yaml, ...code.compile(addDependency)() } : yaml;
    return (await validate(data)) as Record<string, unknown>;
  }

  const frontmatterAt: Record<string, unknown> = {};
  if (listed) {
    const run = code.compile(addDependency);
    for (const item of staticParams)
      frontmatterAt[JSON.stringify(item)] = await validate({ ...yaml, ...run(item) });
  }
  return { ...yaml, _frontmatterAt: frontmatterAt };
}

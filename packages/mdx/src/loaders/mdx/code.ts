import { statSync } from 'node:fs';
import { parse, stripTypes } from '@fumari/oxc-wasm';
import type { ImportDeclaration, Statement } from '@oxc-project/types';
import type { Program } from 'estree-jsx';
import { buildJsx } from 'estree-util-build-jsx';
import { toJs } from 'estree-util-to-js';
import { valueToEstree } from 'estree-util-value-to-estree';
import type { Params } from 'fumadocs-core/source';
import type { Core } from '@/core';
import type { DocCollectionItem } from '@/config/build';
import { parseMDX, type BuildMDXOptions, type ParseMDXOptions } from '@/loaders/mdx/build';
import { frontmatterModule, hasFrontmatterCode } from '../../../../shared/frontmatter-code';

interface ModuleRun {
  /** the code it ran in place of its file */
  code?: string;
  result: Promise<{
    exports: Record<string, unknown>;
    /** the files it read with their modification times */
    inputs: [string, number][];
  }>;
}

/** the last run of each module */
const modules = new Map<string, ModuleRun>();

/**
 * Run a module with the evaluator of the integration, like a meta file in TypeScript. Every page of a dynamic folder
 * reads its meta file, it runs again only when it or a file it reads changes.
 *
 * @param code - the JavaScript of the module in place of its file
 */
export async function runModule(
  core: Core,
  file: string,
  code: string | undefined,
  addDependency: (file: string) => void,
): Promise<Record<string, unknown>> {
  let run = modules.get(file);
  const prev = run && run.code === code ? await run.result.catch(() => undefined) : undefined;
  if (!prev || prev.inputs.some(([input, time]) => mtime(input) !== time)) {
    const latest = modules.get(file);
    // concurrent calls of the same code share the first new run
    if (latest !== run && latest?.code === code) {
      run = latest;
    } else {
      const started = Date.now();
      run = {
        code,
        result: core.evaluate(file, { code }).then(({ exports, inputs }) => ({
          exports,
          // its code replaces the file, a change of the file is a change of the code
          inputs: stamp(
            code === undefined ? inputs : inputs.filter((input) => input !== file),
            started,
          ),
        })),
      };
      modules.set(file, run);
    }
  }

  const { exports, inputs } = await run!.result;
  for (const [input] of inputs) addDependency(input);
  return exports;
}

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
 * run started may have been read before the change, its time is `NaN` so it never matches.
 */
export function stamp(files: Iterable<string>, started: number): [string, number][] {
  return Array.from(files, (file) => {
    const time = mtime(file);
    return [file, time < started ? time : NaN];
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
      /** run it into a function of the params */
      async compile(
        addDependency: (file: string) => void,
      ): Promise<(params?: Params) => Record<string, unknown>> {
        const code = compileCode(frontmatter.module, 'tsx');
        return (await runModule(core, filePath, code, addDependency)).frontmatter as never;
      },
    };
  }
}

/**
 * The members that the frontmatter in code adds to the YAML frontmatter. Like meta files in code, the output reads the
 * values from the code, the schema only validates them, for each params of a dynamic page.
 */
export async function frontmatterMembers(
  code: NonNullable<Awaited<ReturnType<typeof frontmatterCode>>>,
  {
    yaml,
    staticParams,
    validate,
    addDependency,
  }: {
    yaml: Record<string, unknown>;
    staticParams: Params[] | undefined;
    validate: (data: Record<string, unknown>) => unknown;
    addDependency: (file: string) => void;
  },
): Promise<string> {
  const run = await code.compile(addDependency);
  for (const params of staticParams ?? [undefined]) await validate({ ...yaml, ...run(params) });
  return staticParams ? `_frontmatterCode: ${code.fn}` : `...(${code.fn})()`;
}

/** the code of the frontmatter export, with the members of its frontmatter in code */
export function frontmatterValue(data: Record<string, unknown>, members?: string): string {
  return members ? `{ ...${valueCode(data)}, ${members} }` : valueCode(data);
}

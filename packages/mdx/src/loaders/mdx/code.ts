import { statSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { parse, stripTypes } from '@fumari/oxc-wasm';
import type { ImportDeclaration, Statement } from '@oxc-project/types';
import type { Program } from 'estree-jsx';
import { buildJsx } from 'estree-util-build-jsx';
import { toJs } from 'estree-util-to-js';
import type { Params } from 'fumadocs-core/source';
import type { Core } from '@/core';
import type { DocCollectionItem } from '@/config/build';
import type { MdxjsEsm } from 'mdast-util-mdx';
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
          inputs: stamp(inputs, started),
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
 * parses. It runs at build time with the imports it reads, the statements before it in its ESM block and the params of a
 * page as `props`, the content no longer has it.
 *
 * `tree` is the page without it, the offsets of `content` and the tree are the source's.
 */
export async function frontmatterCode(
  core: Core,
  collection: DocCollectionItem | undefined,
  options: ParseMDXOptions & Pick<BuildMDXOptions, 'filePath'>,
) {
  const { filePath, source } = options;
  if (!filePath.endsWith('.mdx') || !hasFrontmatterCode(source)) return;
  const tree = await parseMDX(core, collection, options);
  const blocks: { node: MdxjsEsm; statements: Statement[] }[] = [];
  const imports: [ImportDeclaration, string][] = [];
  for (const node of tree.children) {
    if (node.type !== 'mdxjsEsm') continue;
    const { value } = node;
    const statements = parse(value, 'tsx').body;
    for (const statement of statements)
      if (statement.type === 'ImportDeclaration')
        imports.push([statement, value.slice(statement.start, statement.end)]);
    blocks.push({ node, statements });
  }

  for (const { node, statements } of blocks) {
    const frontmatter = frontmatterModule(node.value, statements, imports);
    if (!frontmatter) continue;
    const [start, end] = frontmatter.remove;
    // spaces keep the offsets and lines, for the positions of nodes and errors
    const blank = (text: string) =>
      text.slice(0, start) + text.slice(start, end).replace(/[^\n]/g, ' ') + text.slice(end);
    const offset = node.position!.start.offset!;
    node.value = blank(node.value);
    // the ESTree of MDX.js, its offsets are in the source
    const program = node.data?.estree;
    if (program) {
      const at = (item: object) => (item as { start: number }).start === offset + start;
      program.body = program.body.filter((statement) => {
        if (at(statement)) return false;
        if (
          statement.type === 'ExportNamedDeclaration' &&
          statement.declaration?.type === 'VariableDeclaration'
        ) {
          const { declaration } = statement;
          declaration.declarations = declaration.declarations.filter((item) => !at(item));
        }
        return true;
      });
    }

    return {
      ...frontmatter,
      tree,
      content: source.slice(0, offset) + blank(source.slice(offset)),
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
 * The frontmatter of a page, validated: the YAML with its frontmatter in code. A dynamic file has the frontmatter in
 * code of each params in `_frontmatterAt`.
 *
 * `code` is the members that the frontmatter export adds to `data`, for the values in code that aren't data.
 *
 * @param listed - whether to run the frontmatter in code of a dynamic file
 */
export async function resolveFrontmatter({
  filePath,
  code,
  yaml,
  staticParams,
  validate,
  addDependency,
  listed = true,
}: {
  filePath: string;
  code: Awaited<ReturnType<typeof frontmatterCode>>;
  yaml: Record<string, unknown>;
  staticParams: Params[] | undefined;
  validate: (data: Record<string, unknown>) => unknown;
  addDependency: (file: string) => void;
  listed?: boolean;
}): Promise<{ data: Record<string, unknown>; code?: string }> {
  if (!code) return { data: (await validate(yaml)) as Record<string, unknown> };
  const resolve = async (value: Record<string, unknown>, keys: Set<string>) =>
    withoutCode(
      filePath,
      value,
      (await validate({ ...yaml, ...value })) as Record<string, unknown>,
      keys,
    );
  if (!staticParams) {
    const keys = new Set<string>();
    const data = await resolve((await code.compile(addDependency))(), keys);
    return { data, code: keys.size > 0 ? `...${pickCode(keys)}((${code.fn})())` : undefined };
  }

  const frontmatterAt: Record<string, unknown> = {};
  const keysAt = new Map<string, Set<string>>();
  if (listed) {
    const run = await code.compile(addDependency);
    for (const item of staticParams) {
      const key = JSON.stringify(item);
      const keys = new Set<string>();
      frontmatterAt[key] = await resolve(run(item), keys);
      if (keys.size > 0) keysAt.set(key, keys);
    }
  }
  return {
    data: { ...yaml, _frontmatterAt: frontmatterAt },
    code:
      keysAt.size > 0
        ? `_frontmatterCode: (props) => ${pickCodeAt(keysAt)}[JSON.stringify(props)]?.((${code.fn})(props))`
        : undefined,
  };
}

/**
 * The validated data without the values in code that aren't data, like React elements: the output reads them from
 * the code, so the schema can validate them but not transform them.
 *
 * @param keys - receives the keys of these values
 */
export function withoutCode(
  filePath: string,
  code: Record<string, unknown>,
  validated: Record<string, unknown>,
  keys: Set<string>,
): Record<string, unknown> {
  let data = validated;
  for (const key in code) {
    if (!(key in validated) || isData(validated[key])) continue;
    if (!isDeepStrictEqual(code[key], validated[key]))
      throw new Error(
        `${filePath}: the schema changed "${key}" (a transform, default or removed key), values in code that aren't data, like React elements, must pass through it unchanged`,
      );
    if (data === validated) data = { ...validated };
    delete data[key];
    keys.add(key);
  }
  return data;
}

/** the code of a function that picks `keys` of an object */
export function pickCode(keys: Set<string>): string {
  const members = Array.from(keys, (key) => {
    const name = JSON.stringify(key);
    return `${name}: v[${name}]`;
  });
  return `((v) => ({ ${members.join(', ')} }))`;
}

/**
 * The code of an object with the {@link pickCode} of each params, by the JSON of params: the keys of values in code
 * differ between params, the other params keep their validated data.
 */
export function pickCodeAt(keysAt: Map<string, Set<string>>): string {
  const members = Array.from(keysAt, ([key, keys]) => `${JSON.stringify(key)}: ${pickCode(keys)}`);
  return `({ ${members.join(', ')} })`;
}

/** whether a value is the data that the output serializes, like YAML */
function isData(value: unknown): boolean {
  if (typeof value === 'function' || typeof value === 'symbol') return false;
  if (typeof value !== 'object' || value === null || value instanceof Date) return true;
  if (Array.isArray(value)) return value.every(isData);
  const proto = Object.getPrototypeOf(value);
  return (proto === Object.prototype || proto === null) && Object.values(value).every(isData);
}

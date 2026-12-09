import path from 'node:path';
import MagicString from 'magic-string';
import { analyze, ParseError, type ModuleSymbol } from '@fumari/oxc-wasm';
import type {
  CallExpression,
  Expression,
  ImportDeclaration,
  ObjectMethodProperty,
  ObjectProperty,
  ObjectPropertyKind,
  Program,
} from '@oxc-project/types';
import { createCodegen, slash } from '@/utils/codegen';
import { MacroModuleId } from './options';

type MacroFn = 'defineDocs' | 'defineCollections';

/** the default `files` of collections, meta files in code are named like `meta.ts` */
const SupportedPatterns = {
  doc: '**/*.{mdx,md}',
  meta: '**/{*.{json,yaml},meta{,.*}.{js,ts,jsx,tsx}}',
};
type TopLevelStatement = Program['body'][number];

interface MacroCall {
  /**
   * name of the top-level variable the macro is assigned to
   */
  name: string;
  fn: MacroFn;
  node: CallExpression;
  /**
   * the top-level statement declaring the variable
   */
  statement: TopLevelStatement;
  options: Expression | undefined;
}

interface ParsedMacroModule {
  program: Program;
  symbols: ModuleSymbol[];
  imports: ImportDeclaration[];
  calls: MacroCall[];
}

export interface MacroTransformOptions {
  code: string;
  /**
   * absolute path of the module
   */
  file: string;
  /**
   * project root (absolute), `dir` options and `cfg` queries are relative to it
   */
  root: string;
  target: 'vite' | 'import';
  /**
   * compile for the browser: a collection only imports what its `client()` loads
   */
  browser?: boolean;
}

export interface MacroTransformResult {
  code: string;
  map: unknown;
  /**
   * absolute paths of content directories referenced by macro calls, for directory-level invalidation
   */
  dirs: string[];
}

export class MacroTransformError extends Error {
  constructor(file: string, code: string, offset: number, message: string) {
    const { line, column } = position(code, offset);
    super(`[MDX] ${file}:${line}:${column}: ${message}`);
  }
}

function position(code: string, offset: number) {
  let line = 1;
  let lineStart = 0;

  for (let i = 0; i < offset && i < code.length; i++) {
    if (code.charCodeAt(i) === 10) {
      line++;
      lineStart = i + 1;
    }
  }

  return { line, column: offset - lineStart + 1 };
}

/**
 * The identity of a macro collection: the module that declares it (relative to root) + the
 * name of its top-level variable.
 *
 * `#` cannot appear in a JS identifier, so the name is always the segment after the last one.
 */
export function macroId(cfg: string, name: string): string {
  return `${cfg}#${name}`;
}

export function parseMacroId(id: string): { cfg: string; name: string } | undefined {
  const at = id.lastIndexOf('#');
  if (at === -1) return;

  const cfg = id.slice(0, at);
  const name = id.slice(at + 1);
  if (!cfg || !name) return;

  return { cfg, name };
}

function analyzeModule(code: string, file: string) {
  try {
    return analyze(code, file.endsWith('x') ? 'tsx' : 'ts');
  } catch (error) {
    if (!(error instanceof ParseError)) throw error;
    throw new MacroTransformError(
      file,
      code,
      error.pos,
      `failed to parse module: ${error.message}`,
    );
  }
}

/**
 * extract statically analyzable values (JSON-like literals only)
 */
function staticValue(node: Expression): { ok: true; value: unknown } | { ok: false } {
  switch (node.type) {
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
      return staticValue(node.expression);
    case 'Literal':
      if ('regex' in node || 'bigint' in node) return { ok: false };
      return { ok: true, value: node.value };
    case 'TemplateLiteral':
      if (node.expressions.length > 0) return { ok: false };
      return { ok: true, value: node.quasis[0]?.value.cooked ?? '' };
    case 'ArrayExpression': {
      const out: unknown[] = [];
      for (const element of node.elements) {
        if (!element || element.type === 'SpreadElement') return { ok: false };
        const item = staticValue(element);
        if (!item.ok) return item;
        out.push(item.value);
      }
      return { ok: true, value: out };
    }
    case 'ObjectExpression': {
      const out: Record<string, unknown> = {};
      for (const property of node.properties) {
        const key = propertyKey(property);
        if (key === undefined || property.type !== 'Property') return { ok: false };
        const item = staticValue(property.value);
        if (!item.ok) return item;
        out[key] = item.value;
      }
      return { ok: true, value: out };
    }
    case 'UnaryExpression': {
      if (node.operator !== '-') return { ok: false };
      const item = staticValue(node.argument);
      if (!item.ok || typeof item.value !== 'number') return { ok: false };
      return { ok: true, value: -item.value };
    }
    default:
      return { ok: false };
  }
}

function propertyKey(property: ObjectPropertyKind): string | undefined {
  if (property.type !== 'Property' || property.computed) return;
  const { key } = property;
  if (key.type === 'Identifier') return key.name;
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
}

function requireStatic<T>(
  ctx: { file: string; code: string },
  node: Expression | undefined,
  name: string,
  check: (value: unknown) => value is T,
  expected: string,
): T | undefined {
  if (!node) return;
  const result = staticValue(node);

  if (!result.ok || !check(result.value)) {
    throw new MacroTransformError(
      ctx.file,
      ctx.code,
      node.start,
      `the \`${name}\` option of a macro must be ${expected}, since it affects how content files are bundled. Move dynamic logic into other options like \`schema\` or \`mdxOptions\`.`,
    );
  }

  return result.value;
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isString);

function parseMacroModule(code: string, file: string): ParsedMacroModule | null {
  const { program, symbols } = analyzeModule(code, file);
  const scope = new Map<string, ModuleSymbol>();
  for (const symbol of symbols) scope.set(symbol.name, symbol);
  /** the offsets of references to macro functions */
  const macroReferences = new Map<number, MacroFn>();
  const imports: ImportDeclaration[] = [];

  for (const statement of program.body) {
    if (
      (statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportAllDeclaration') &&
      statement.source?.value === MacroModuleId
    ) {
      throw new MacroTransformError(
        file,
        code,
        statement.start,
        `re-exporting from ${MacroModuleId} is not supported.`,
      );
    }

    if (statement.type !== 'ImportDeclaration' || statement.source.value !== MacroModuleId)
      continue;
    if (statement.importKind === 'type') {
      imports.push(statement);
      continue;
    }

    for (const spec of statement.specifiers) {
      if (spec.type !== 'ImportSpecifier') {
        throw new MacroTransformError(
          file,
          code,
          spec.start,
          `only named imports are supported for ${MacroModuleId}.`,
        );
      }
      if (spec.importKind === 'type') continue;

      const name = spec.imported.type === 'Literal' ? spec.imported.value : spec.imported.name;
      if (name !== 'defineDocs' && name !== 'defineCollections') continue;

      for (const reference of scope.get(spec.local.name)?.references ?? [])
        macroReferences.set(reference, name);
    }

    imports.push(statement);
  }

  if (macroReferences.size === 0) {
    return imports.length > 0 ? { program, symbols, imports, calls: [] } : null;
  }

  // a macro collection is identified by its variable name, so it must be the initializer of a
  // top-level `const` declaration with a plain identifier binding.
  const calls: MacroCall[] = [];
  const allowedCallees = new Set<number>();

  for (const statement of program.body) {
    const target =
      statement.type === 'ExportNamedDeclaration' && statement.declaration
        ? statement.declaration
        : statement;
    if (target.type !== 'VariableDeclaration') continue;

    for (const declarator of target.declarations) {
      const init = declarator.init;
      if (init?.type !== 'CallExpression' || init.callee.type !== 'Identifier') continue;
      const fn = macroReferences.get(init.callee.start);
      if (fn === undefined) continue;

      const id = declarator.id;
      if (id.type !== 'Identifier') {
        throw new MacroTransformError(
          file,
          code,
          id.start,
          `a macro collection must be assigned to a plain variable (e.g. \`const docs = ${fn}({ ... })\`), destructuring is not supported because the variable name identifies the collection.`,
        );
      }

      if (target.kind !== 'const') {
        throw new MacroTransformError(
          file,
          code,
          target.start,
          `a macro collection must be declared with \`const\`, since \`${target.kind}\` bindings can be reassigned.`,
        );
      }

      const [options] = init.arguments;
      if (init.arguments.length > 1 || options?.type === 'SpreadElement') {
        throw new MacroTransformError(
          file,
          code,
          init.start,
          `macro calls only accept an inline options object.`,
        );
      }

      allowedCallees.add(init.callee.start);
      calls.push({ name: id.name, fn, node: init, options, statement });
    }
  }

  // reject other references to macro functions (e.g. nested calls, aliasing)
  for (const reference of macroReferences.keys()) {
    if (!allowedCallees.has(reference)) {
      throw new MacroTransformError(
        file,
        code,
        reference,
        `macros from ${MacroModuleId} can only be called as the initializer of a top-level \`const\` declaration, like \`const docs = defineDocs({ ... })\`.`,
      );
    }
  }

  return { program, symbols, imports, calls };
}

function topLevelStatement(program: Program, offset: number): TopLevelStatement | undefined {
  const { body } = program;
  let low = 0;
  let high = body.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const statement = body[mid];
    if (offset < statement.start) high = mid - 1;
    else if (offset >= statement.end) low = mid + 1;
    else return statement;
  }
}

function retainMacroDependencies(parsed: ParsedMacroModule): Set<TopLevelStatement> {
  // statements depend on other statements through top-level symbols only
  const dependencies = new Map<TopLevelStatement, Set<TopLevelStatement>>();
  for (const symbol of parsed.symbols) {
    for (const reference of symbol.references) {
      const statement = topLevelStatement(parsed.program, reference);
      if (!statement) continue;

      for (const declaration of symbol.declarations) {
        const dependency = topLevelStatement(parsed.program, declaration);
        if (!dependency || dependency === statement) continue;

        let refs = dependencies.get(statement);
        if (!refs) dependencies.set(statement, (refs = new Set()));
        refs.add(dependency);
      }
    }
  }

  const retained = new Set<TopLevelStatement>();
  const pending: TopLevelStatement[] = [];
  for (const { statement } of parsed.calls) {
    if (!retained.has(statement)) {
      retained.add(statement);
      pending.push(statement);
    }
  }

  for (let statement = pending.pop(); statement; statement = pending.pop()) {
    for (const dependency of dependencies.get(statement) ?? []) {
      if (!retained.has(dependency)) {
        retained.add(dependency);
        pending.push(dependency);
      }
    }
  }

  return retained;
}

/**
 * Transform a module using the macro API (app mode).
 *
 * Macro calls are replaced with runtime calls + glob imports, macro imports are removed.
 *
 * For the browser, a collection is its content files only, without what its server API reads: the frontmatter of
 * every page, the meta files and the schemas.
 *
 * @returns `null` when the module doesn't use the macro API.
 */
export async function transformMacroModule({
  code,
  file,
  root,
  target,
  browser = false,
}: MacroTransformOptions): Promise<MacroTransformResult | null> {
  const parsed = parseMacroModule(code, file);
  if (!parsed || parsed.calls.length === 0) return null;

  const ctx = { file, code };
  function getProperty(
    object: Expression | undefined,
    name: string,
  ): ObjectProperty | ObjectMethodProperty | undefined {
    if (!object) return;
    if (object.type !== 'ObjectExpression') {
      throw new MacroTransformError(
        file,
        code,
        object.start,
        `the options of a macro must be written inline, since its \`${name}\` option affects how content files are bundled.`,
      );
    }
    const { properties } = object;

    for (let i = properties.length - 1; i >= 0; i--) {
      const property = properties[i];
      if (property.type === 'SpreadElement') {
        throw new MacroTransformError(
          file,
          code,
          property.start,
          `the options of a macro cannot be spread, since its \`${name}\` option affects how content files are bundled.`,
        );
      }
      if (propertyKey(property) === name) return property;
    }
  }

  const cfg = slash(path.relative(root, file));
  const moduleDir = path.dirname(file);
  const codegen = createCodegen({
    target: target === 'vite' ? 'vite' : 'default',
    dir: moduleDir,
  });
  const s = new MagicString(code);
  const dirs: string[] = [];

  let runtimeName = '__fdm';
  while (code.includes(runtimeName)) runtimeName += '_';
  // the schemas of `defineDocs` when it sets none
  const defaultSchemas = `${runtimeName}_schema`;
  let usesDefaultSchemas = false;

  for (const node of parsed.imports) {
    s.remove(node.start, node.end);
  }

  for (const call of parsed.calls) {
    const query = { macro_id: macroId(cfg, call.name) };
    const options = call.options;

    const dir =
      requireStatic(ctx, getProperty(options, 'dir')?.value, 'dir', isString, 'a string literal') ??
      'content/docs';
    const base = path.resolve(root, dir);
    dirs.push(base);

    function docGlobs(docOptions: Expression | undefined) {
      const files = requireStatic(
        ctx,
        getProperty(docOptions, 'files')?.value,
        'files',
        isStringArray,
        'an array of string literals',
      ) ?? [SupportedPatterns.doc];
      const isAsync =
        requireStatic(
          ctx,
          getProperty(docOptions, 'async')?.value,
          'async',
          isBoolean,
          'a boolean literal',
        ) ?? true;
      return { files, isAsync };
    }

    /** the schema of a collection as written, it runs in the runtime call */
    function schemaArg(collectionOptions: Expression | undefined, fallback?: string): string[] {
      const schema = getProperty(collectionOptions, 'schema');
      // the whole property, it can be a method or a getter
      if (schema) return [code.slice(schema.start, schema.end)];
      if (!fallback) return [];
      usesDefaultSchemas = true;
      return [`schema: ${defaultSchemas}.${fallback}`];
    }

    async function generateDocArgs(docOptions: Expression | undefined): Promise<string[]> {
      const { files, isAsync } = docGlobs(docOptions);
      const args: string[] = [];

      if (browser) {
        args.push(
          `entries: ${await codegen.generateGlobImport(files, { base, eager: !isAsync, query })}`,
        );
      } else if (isAsync) {
        const [head, body] = await Promise.all([
          codegen.generateGlobImport(files, {
            base,
            eager: true,
            query: { ...query, only: 'frontmatter' },
          }),
          codegen.generateGlobImport(files, {
            base,
            query,
          }),
        ]);
        args.push(`head: ${head}`, `body: ${body}`);
      } else {
        args.push(
          `entries: ${await codegen.generateGlobImport(files, {
            base,
            eager: true,
            query,
          })}`,
        );
      }

      return args;
    }

    async function generateMetaArgs(metaOptions: Expression | undefined): Promise<string[]> {
      const files = requireStatic(
        ctx,
        getProperty(metaOptions, 'files')?.value,
        'files',
        isStringArray,
        'an array of string literals',
      ) ?? [SupportedPatterns.meta];

      return [
        `entries: ${await codegen.generateGlobImport(files, {
          base,
          eager: true,
          query,
        })}`,
      ];
    }

    const baseArg = `base: ${JSON.stringify(slash(dir))}`;
    /** the client of a collection, which bundlers drop from a client bundle that doesn't use it */
    const clientCall = (fn: string, args: string[] = []) =>
      `/* @__PURE__ */ ${runtimeName}.${fn}(${args.length > 0 ? `{ ${args.join(', ')} }` : ''})`;
    let replacement: string;
    if (call.fn === 'defineDocs' && browser) {
      replacement = clientCall('docs', await generateDocArgs(getProperty(options, 'docs')?.value));
    } else if (call.fn === 'defineDocs') {
      const docOptions = getProperty(options, 'docs')?.value;
      const metaOptions = getProperty(options, 'meta')?.value;
      const { isAsync } = docGlobs(docOptions);
      const docArgs = [
        ...(await generateDocArgs(docOptions)),
        ...schemaArg(docOptions, 'pageSchema'),
      ];
      const metaArgs = [
        ...(await generateMetaArgs(metaOptions)),
        ...schemaArg(metaOptions, 'metaSchema'),
      ];

      replacement = `await ${runtimeName}.${isAsync ? 'docsAsync' : 'docs'}({ ${baseArg}, docs: { ${docArgs.join(', ')} }, meta: { ${metaArgs.join(', ')} } })`;
    } else {
      const type = requireStatic(
        ctx,
        getProperty(options, 'type')?.value,
        'type',
        (value): value is 'doc' | 'meta' => value === 'doc' || value === 'meta',
        '"doc" or "meta"',
      );
      if (type === undefined) {
        throw new MacroTransformError(
          ctx.file,
          ctx.code,
          call.node.start,
          'defineCollections requires a `type` option.',
        );
      }

      if (browser) {
        replacement = clientCall(type, type === 'doc' ? await generateDocArgs(options) : []);
      } else if (type === 'meta') {
        const args = [baseArg, ...(await generateMetaArgs(options)), ...schemaArg(options)];
        replacement = `await ${runtimeName}.meta({ ${args.join(', ')} })`;
      } else {
        const { isAsync } = docGlobs(options);
        const args = [baseArg, ...(await generateDocArgs(options)), ...schemaArg(options)];

        replacement = `await ${runtimeName}.${isAsync ? 'docAsync' : 'doc'}({ ${args.join(', ')} })`;
      }
    }

    s.overwrite(call.node.start, call.node.end, replacement);
  }

  const banner = [
    `import * as ${runtimeName} from "fumadocs-mdx/runtime/macro${browser ? '.browser' : ''}";`,
    ...(usesDefaultSchemas
      ? [`import * as ${defaultSchemas} from "fumadocs-core/source/schema";`]
      : []),
    // hoisted glob imports (target: 'import')
    ...codegen.imports.flat(),
    '',
  ];
  s.prepend(banner.join('\n'));

  return {
    code: s.toString(),
    map: s.generateMap({ hires: 'boundary', source: file }),
    dirs,
  };
}

export interface MacroConfigTransformOptions {
  code: string;
  file: string;
  /**
   * path of the module relative to root
   */
  cfg: string;
  /**
   * `Symbol.for` key of the global registration function
   */
  registerKey: string;
}

/**
 * Transform a module using the macro API (config mode), for evaluation in the build process.
 *
 * Macro calls are replaced with global registration calls keyed by macro id, such that evaluating
 * the module collects the raw (non-serializable) collection options.
 *
 * @returns `null` when the module doesn't use the macro API.
 */
export function transformMacroConfigModule({
  code,
  file,
  cfg,
  registerKey,
}: MacroConfigTransformOptions): string | null {
  // the evaluator passes every module of the graph, like JSON files
  if (!code.includes(MacroModuleId)) return null;
  const parsed = parseMacroModule(code, file);
  if (!parsed) return null;

  const s = new MagicString(code);
  if (parsed.calls.length > 0) {
    const retained = retainMacroDependencies(parsed);
    for (const statement of parsed.program.body) {
      if (!retained.has(statement)) s.remove(statement.start, statement.end);
    }
  }

  for (const node of parsed.imports) {
    s.remove(node.start, node.end);
  }

  for (const call of parsed.calls) {
    const { callee } = call.node;
    s.overwrite(
      callee.start,
      callee.end,
      `(globalThis[Symbol.for(${JSON.stringify(registerKey)})])`,
    );

    const prefix = `${JSON.stringify(macroId(cfg, call.name))}, ${JSON.stringify(call.fn)}, `;
    if (call.options) {
      s.appendLeft(call.options.start, prefix);
    } else {
      // no argument: insert before the closing parenthesis
      s.appendLeft(call.node.end - 1, `${prefix}undefined`);
    }
  }

  return s.toString();
}

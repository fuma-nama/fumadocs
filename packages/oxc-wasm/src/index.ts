import { readFileSync } from 'node:fs';
import type { Node, Program, TSModuleBlock } from '@oxc-project/types';

export type Lang = 'js' | 'jsx' | 'ts' | 'tsx';

/** the exports of `src/lib.rs` */
interface Parser {
  memory: WebAssembly.Memory;
  input: (len: number) => number;
  parse: (typescript: boolean, jsx: boolean, symbols: boolean) => number;
  output: () => number;
  output_len: () => number;
}

/** A symbol declared in the module scope, like an import or a top-level variable. */
export interface ModuleSymbol {
  name: string;
  /** offsets of the identifiers that declare it, more than one for merged declarations */
  declarations: number[];
  /** offsets of the identifiers that read or write its value, references in types are left out */
  references: number[];
}

/** A syntax error in the code. */
export class ParseError extends SyntaxError {
  /** the UTF-16 offset of the error */
  pos: number;

  constructor(message: string, pos: number) {
    super(message);
    this.pos = pos;
  }
}

let parser: Parser | undefined;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function run(code: string, lang: Lang, symbols: boolean): string {
  parser ??= new WebAssembly.Instance(
    new WebAssembly.Module(readFileSync(new URL('../oxc.wasm', import.meta.url))),
  ).exports as unknown as Parser;

  const source = encoder.encode(code);
  // `input()` may grow the memory, so read the buffer after it
  const ptr = parser.input(source.length);
  new Uint8Array(parser.memory.buffer, ptr, source.length).set(source);
  const pos = parser.parse(
    lang === 'ts' || lang === 'tsx',
    lang === 'jsx' || lang === 'tsx',
    symbols,
  );
  const output = decoder.decode(
    new Uint8Array(parser.memory.buffer, parser.output(), parser.output_len()),
  );
  if (pos !== -1) throw new ParseError(output, pos);
  return output;
}

/**
 * Parse a module into ESTree, TS-ESTree for TypeScript.
 * Its offsets in `start`, `end` and `range` are UTF-16, like JavaScript strings.
 *
 * @throws {ParseError} on invalid code
 */
export function parse(code: string, lang: Lang): Program {
  return JSON.parse(run(code, lang, false));
}

/**
 * Parse a module like `parse()`, with the symbols of its module scope.
 *
 * @throws {ParseError} on invalid code
 */
export function analyze(code: string, lang: Lang): { program: Program; symbols: ModuleSymbol[] } {
  return JSON.parse(run(code, lang, true));
}

/** children that only hold types */
const typeOnly = new Set([
  'TSTypeAnnotation',
  'TSTypeParameterDeclaration',
  'TSTypeParameterInstantiation',
]);

/** statements and class members that only declare types */
const typeDeclarations = new Set([
  'TSInterfaceDeclaration',
  'TSTypeAliasDeclaration',
  'TSDeclareFunction',
  'TSIndexSignature',
  'TSNamespaceExportDeclaration',
  'TSAbstractMethodDefinition',
  'TSAbstractPropertyDefinition',
  'TSAbstractAccessorProperty',
]);

/** syntax with runtime semantics, removing it would change what the code does */
const unsupported = new Set([
  'TSEnumDeclaration',
  'TSModuleDeclaration',
  'TSParameterProperty',
  'TSImportEqualsDeclaration',
  'TSExportAssignment',
]);

const modifiers = /\b(?:public|private|protected|readonly|override|declare|abstract)\b\s*/g;

interface Cut {
  start: number;
  end: number;
  /** a statement takes its lines, an item its comma, a word the space before it */
  kind?: 'statement' | 'item' | 'word';
}

/**
 * Remove TypeScript syntax and keep everything else as written, including comments, blank lines and quotes.
 * Imports that only types use are removed.
 *
 * @throws {ParseError} on invalid code
 * @throws {Error} on enums, namespaces with values, parameter properties, `import =` and `export =`
 */
export function stripTypes(code: string, lang: 'ts' | 'tsx'): string {
  const program = parse(code, lang);
  const cuts: Cut[] = [];
  const valueRefs = new Set<string>();
  const typeRefs = new Set<string>();
  /** names of declarations that only declare types */
  const typeNames = new Set<string>();

  function cut(start: number, end: number, kind?: Cut['kind']) {
    cuts.push({ start, end, kind });
  }

  /** remove the first `?` or `!` after `from` */
  function cutMark(from: number) {
    const at = from + code.slice(from).search(/[?!]/);
    cut(at, at + 1);
  }

  /** the `?` of an optional parameter, the types of oxc leave `optional: true` out */
  function cutOptional(node: Node) {
    if (!('optional' in node && node.optional === true)) return;
    const end =
      'typeAnnotation' in node && node.typeAnnotation ? node.typeAnnotation.start : node.end;
    const at = code.lastIndexOf('?', end - 1);
    cut(at, at + 1);
  }

  function collectTypeRefs(value: unknown) {
    if (Array.isArray(value)) {
      for (const child of value) collectTypeRefs(child);
      return;
    }
    if (!isNode(value)) return;
    if (value.type === 'Identifier') typeRefs.add(value.name);
    for (const child of Object.values(value)) collectTypeRefs(child);
  }

  function visit(value: unknown, parent?: Node, key?: string) {
    if (Array.isArray(value)) {
      for (const child of value) visit(child, parent, key);
      return;
    }
    if (!isNode(value)) return;
    const node = value;

    if (typeOnly.has(node.type)) {
      collectTypeRefs(node);
      return cut(node.start, node.end);
    }
    if (isTypeStatement(node)) {
      if ('id' in node && node.id?.type === 'Identifier') typeNames.add(node.id.name);
      if (node.type !== 'ImportDeclaration') collectTypeRefs(node);
      // `export interface A {}`: the export goes with its declaration
      const statement =
        key === 'declaration' &&
        (parent?.type === 'ExportNamedDeclaration' || parent?.type === 'ExportDefaultDeclaration')
          ? parent
          : node;
      return cut(statement.start, statement.end, 'statement');
    }
    if (unsupported.has(node.type))
      throw new Error(`Cannot strip ${node.type}, it has runtime semantics`);

    switch (node.type) {
      // the expression may be in parentheses, which its range leaves out
      case 'TSAsExpression':
      case 'TSSatisfiesExpression': {
        const keyword = node.type === 'TSAsExpression' ? 'as' : 'satisfies';
        cut(code.lastIndexOf(keyword, node.typeAnnotation.start), node.end, 'word');
        collectTypeRefs(node.typeAnnotation);
        return visit(node.expression, node, 'expression');
      }
      case 'TSNonNullExpression':
        cut(node.end - 1, node.end);
        return visit(node.expression, node, 'expression');
      case 'TSTypeAssertion':
        cut(node.start, code.indexOf('>', node.typeAnnotation.end) + 1);
        collectTypeRefs(node.typeAnnotation);
        return visit(node.expression, node, 'expression');
      // the class cuts the whole `implements` clause
      case 'TSClassImplements':
        return collectTypeRefs(node);
      case 'ImportSpecifier':
        if (node.importKind === 'type') cut(node.start, node.end, 'item');
        return;
      case 'ExportSpecifier':
        if (node.exportKind === 'type') return cut(node.start, node.end, 'item');
        if (node.local.type === 'Identifier') valueRefs.add(node.local.name);
        return;
      case 'ImportDefaultSpecifier':
      case 'ImportNamespaceSpecifier':
        return;
      case 'Identifier':
        if (key === 'params' && node.name === 'this') return cut(node.start, node.end, 'item');
        cutOptional(node);
        valueRefs.add(node.name);
        break;
      case 'ObjectPattern':
      case 'ArrayPattern':
        cutOptional(node);
        break;
      case 'VariableDeclarator':
        if (node.definite) cutMark(node.id.start);
        break;
      case 'JSXIdentifier':
        valueRefs.add(node.name);
        break;
      // the classic JSX runtime reads `React`
      case 'JSXElement':
      case 'JSXFragment':
        valueRefs.add('React');
        break;
      case 'ClassDeclaration':
      case 'ClassExpression':
        if (node.abstract) {
          const at = code.indexOf('abstract', node.decorators.at(-1)?.end ?? node.start);
          cut(at, code.indexOf('class', at));
        }
        if (node.implements && node.implements.length > 0) {
          const keyword = code.lastIndexOf('implements', node.implements[0].start);
          cut(keyword, node.implements[node.implements.length - 1].end, 'word');
        }
        break;
      case 'PropertyDefinition':
      case 'AccessorProperty':
      case 'MethodDefinition': {
        const from = node.decorators.at(-1)?.end ?? node.start;
        for (const match of code.slice(from, node.key.start).matchAll(modifiers))
          cut(from + match.index, from + match.index + match[0].length);
        if (('optional' in node && node.optional) || ('definite' in node && node.definite))
          cutMark(node.key.end);
        break;
      }
    }

    for (const [childKey, child] of Object.entries(node)) visit(child, node, childKey);
  }

  visit(program.body, program, 'body');

  for (const statement of program.body) {
    if (statement.type === 'ImportDeclaration' && !isTypeStatement(statement)) {
      // an import without uses is shown on purpose, only one that types use goes
      const unused = [];
      let removed = 0;
      for (const specifier of statement.specifiers) {
        if (specifier.type === 'ImportSpecifier' && specifier.importKind === 'type') removed++;
        else if (!valueRefs.has(specifier.local.name) && typeRefs.has(specifier.local.name)) {
          unused.push(specifier);
          removed++;
        }
      }
      if (removed > 0 && removed === statement.specifiers.length)
        cut(statement.start, statement.end, 'statement');
      else for (const specifier of unused) cut(specifier.start, specifier.end, 'item');
    } else if (
      statement.type === 'ExportNamedDeclaration' &&
      !statement.source &&
      !statement.declaration &&
      !isTypeStatement(statement)
    ) {
      // exports of names that only types declare
      const types = [];
      for (const specifier of statement.specifiers) {
        if (
          specifier.exportKind === 'type' ||
          (specifier.local.type === 'Identifier' && typeNames.has(specifier.local.name))
        )
          types.push(specifier);
      }
      if (types.length > 0 && types.length === statement.specifiers.length)
        cut(statement.start, statement.end, 'statement');
      else for (const specifier of types) cut(specifier.start, specifier.end, 'item');
    }
  }

  return applyCuts(code, cuts);
}

function isNode(value: unknown): value is Node {
  return (
    typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string'
  );
}

function isTypeStatement(node: Node): boolean {
  if (('declare' in node && node.declare) || typeDeclarations.has(node.type)) return true;

  switch (node.type) {
    case 'TSModuleDeclaration':
      return node.kind === 'global' || node.id.type === 'Literal' || !hasValues(node.body);
    case 'ImportDeclaration':
    case 'TSImportEqualsDeclaration':
      return node.importKind === 'type';
    case 'ExportNamedDeclaration':
    case 'ExportAllDeclaration':
      return node.exportKind === 'type';
    case 'MethodDefinition':
      return node.value.type === 'TSEmptyBodyFunctionExpression';
    default:
      return false;
  }
}

function hasValues(body: TSModuleBlock | undefined): boolean {
  if (!body) return false;
  for (const statement of body.body) {
    const declaration =
      statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration && !isTypeStatement(declaration)) return true;
  }
  return false;
}

function applyCuts(code: string, cuts: Cut[]): string {
  cuts.sort((a, b) => a.start - b.start || b.end - a.end);
  let out = '';
  let last = 0;

  for (let { start, end, kind } of cuts) {
    if (end <= last) continue;
    start = Math.max(start, last);

    if (kind === 'statement') {
      // the whole lines of a statement, with its comments above
      const lineStart = code.lastIndexOf('\n', start - 1) + 1;
      const lineEnd = code.indexOf('\n', end);
      const rest = code.slice(end, lineEnd === -1 ? code.length : lineEnd);
      if (/^[ \t]*$/.test(code.slice(lineStart, start)) && /^[ \t;]*(?:\/\/[^\n]*)?$/.test(rest)) {
        start = Math.max(last, commentsAbove(code, lineStart));
        end = lineEnd === -1 ? code.length : lineEnd + 1;
        // one blank line between the code around it
        if (
          (start === 0 || code.slice(0, start).endsWith('\n\n')) &&
          /^[ \t]*\n/.test(code.slice(end))
        )
          end = code.indexOf('\n', end) + 1;
      }
    } else if (kind === 'item') {
      const lineStart = code.lastIndexOf('\n', start - 1) + 1;
      const line = /^[ \t]*,?[ \t]*\n/.exec(code.slice(end));
      const after = /^\s*,[ \t]*/.exec(code.slice(end));
      const before = /,\s*$/.exec(code.slice(last, start));
      // an item on its own line takes the line
      if (line && lineStart >= last && /^[ \t]*$/.test(code.slice(lineStart, start))) {
        start = lineStart;
        end += line[0].length;
      } else if (after) end += after[0].length;
      else if (before) start -= before[0].length;
    } else if (kind === 'word') {
      const before = /[ \t]+$/.exec(code.slice(last, start));
      if (before) start -= before[0].length;
    }

    out += code.slice(last, start);
    last = end;
  }

  return (out + code.slice(last)).replace(/^\s*\n/, '').trimEnd();
}

/** the start of the comment lines right above `lineStart` */
function commentsAbove(code: string, lineStart: number): number {
  let start = lineStart;
  while (start > 0) {
    const prev = code.lastIndexOf('\n', start - 2) + 1;
    const line = code.slice(prev, start - 1).trim();
    if (line.length === 0 || !/^(?:\/\/|\/\*|\*)|\*\/$/.test(line)) break;
    start = prev;
  }
  return start;
}

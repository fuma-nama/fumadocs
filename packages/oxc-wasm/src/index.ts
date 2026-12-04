import type { Program } from '@oxc-project/types';
import wasm from '../oxc.wasm';

export type Lang = 'js' | 'jsx' | 'ts' | 'tsx';

/** the exports of `src/lib.rs` */
interface Exports {
  memory: WebAssembly.Memory;
  input: (len: number) => number;
  parse: (typescript: boolean, jsx: boolean, symbols: boolean) => number;
  strip_types: (jsx: boolean) => number;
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

/** A syntax error in the code, or syntax that `stripTypes()` cannot remove. */
export class ParseError extends SyntaxError {
  /** the UTF-16 offset of the error */
  pos: number;

  constructor(message: string, pos: number) {
    super(message);
    this.pos = pos;
  }
}

let exports: Exports | undefined;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Write the code to the input, run `fn` and read its output. */
function call(code: string, fn: (exports: Exports) => number): string {
  exports ??= new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports as unknown as Exports;

  const source = encoder.encode(code);
  // `input()` may grow the memory, so read the buffer after it
  const ptr = exports.input(source.length);
  new Uint8Array(exports.memory.buffer, ptr, source.length).set(source);
  const pos = fn(exports);
  const output = decoder.decode(
    new Uint8Array(exports.memory.buffer, exports.output(), exports.output_len()),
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
  return JSON.parse(call(code, (exports) => exports.parse(isTS(lang), isJSX(lang), false)));
}

/**
 * Parse a module like `parse()`, with the symbols of its module scope.
 *
 * @throws {ParseError} on invalid code
 */
export function analyze(code: string, lang: Lang): { program: Program; symbols: ModuleSymbol[] } {
  return JSON.parse(call(code, (exports) => exports.parse(isTS(lang), isJSX(lang), true)));
}

/**
 * Remove TypeScript syntax and keep everything else as written, including comments, blank lines and quotes.
 * Imports that only types use are removed.
 *
 * @throws {ParseError} on invalid code, and on enums, namespaces with values, parameter properties, `import =` and `export =`
 */
export function stripTypes(code: string, lang: 'ts' | 'tsx'): string {
  return call(code, (exports) => exports.strip_types(lang === 'tsx'));
}

function isTS(lang: Lang) {
  return lang === 'ts' || lang === 'tsx';
}

function isJSX(lang: Lang) {
  return lang === 'jsx' || lang === 'tsx';
}

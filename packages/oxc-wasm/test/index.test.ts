import { expect, test } from 'vitest';
import { analyze, parse, ParseError, stripTypes } from '@/index';

test('parse: TS-ESTree with UTF-16 offsets', () => {
  const program = parse('const café: number = (1 as any);', 'ts');
  const [declaration] = program.body;

  expect(declaration.type).toBe('VariableDeclaration');
  if (declaration.type !== 'VariableDeclaration') return;
  expect(declaration.declarations[0].id).toMatchObject({ name: 'café', start: 6, end: 18 });
  expect(declaration.declarations[0].init?.type).toBe('TSAsExpression');
  expect(() => parse('const café = ;', 'js')).toThrow(
    expect.objectContaining({ constructor: ParseError, pos: 13 }),
  );
});

test('analyze: symbols of the module scope', () => {
  const code = `import { type Options, create } from 'lib';
enum Kind { A }
namespace Kind { export const B = 1 }
const café = create(Kind.A);
export type { create as Create };
let typed: typeof create;
export { café };`;
  const { symbols } = analyze(code, 'ts');
  const symbol = (name: string) => symbols.find((symbol) => symbol.name === name);

  expect(symbol('Options')).toEqual({
    name: 'Options',
    declarations: [code.indexOf('Options')],
    references: [],
  });
  // references in types are left out
  expect(symbol('create')?.references).toEqual([code.indexOf('create(')]);
  expect(symbol('Kind')).toEqual({
    name: 'Kind',
    declarations: [code.indexOf('Kind {'), code.lastIndexOf('Kind {')],
    references: [code.indexOf('Kind.A')],
  });
  expect(symbol('café')?.references).toEqual([code.lastIndexOf('café')]);
});

test('stripTypes: keeps the code as written', () => {
  const code = `import type { Config } from './config';
import { type Plugin, createPlugin } from 'plugin';
import { unused } from 'side-effect';

// the options
interface Options {
  name?: string;
}

/** creates a plugin */
export function plugin(this: Window, { name }?: Options, value?: unknown): Plugin {
  const config = createPlugin(name!) satisfies Config;

  return <Plugin>(config as unknown);
}

export abstract class Base<T> extends Array<T> implements Options {
  private readonly name?: string = 'base';
  declare value: T;
  abstract run(): void;
}

export type { Options };`;

  expect(stripTypes(code, 'ts')).toBe(`import { createPlugin } from 'plugin';
import { unused } from 'side-effect';

/** creates a plugin */
export function plugin({ name }, value) {
  const config = createPlugin(name);

  return (config);
}

export class Base extends Array {
  name = 'base';
}`);
});

test('stripTypes: TSX', () => {
  expect(
    stripTypes(
      `import type { ReactNode } from 'react';

export const Card = <T,>({ children }: { children: ReactNode }) => <div>{children}</div>;`,
      'tsx',
    ),
  ).toBe(`export const Card = ({ children }) => <div>{children}</div>;`);
});

test('stripTypes: imports and exports of types', () => {
  expect(
    stripTypes(
      `import { A, type B, C } from 'a';
import D = require('d');
interface E {}
export { A, type B };
export { type F } from 'f';
export default E;
const x: C | D = A;`,
      'ts',
    ),
  ).toBe(`import { A } from 'a';
export { A };
const x = A;`);
});

test('stripTypes: TypeScript with runtime semantics', () => {
  expect(() => stripTypes('const café = 1;\nenum A { B }', 'ts')).toThrow(
    expect.objectContaining({
      constructor: ParseError,
      message: 'Cannot strip an enum, which has runtime semantics',
      pos: 16,
    }),
  );
  expect(() => stripTypes('class A { constructor(private a: string) {} }', 'ts')).toThrow(
    'Cannot strip a parameter property',
  );
  expect(stripTypes('declare enum A { B }\nnamespace N { type T = string }', 'ts')).toBe('');
});

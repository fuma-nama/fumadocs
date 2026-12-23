import { expect, test } from 'vitest';
import { createGenerator, createProject } from '@/lib/base';
import { getSimpleForm } from '@/lib/get-simple-form';
import { isVariableDeclaration, type Node } from 'typescript/ast';
import path from 'node:path';
import { fileURLToPath } from 'url';

const generator = createGenerator({
  cache: false,
});

const relative = (s: string): string => path.resolve(fileURLToPath(new URL(s, import.meta.url)));

test('class members', async () => {
  const out = await generator.generateDocumentation(
    {
      path: 'index.ts',
      content: `
    export class MyClass {
        #name: string;
        private test: string;
        age: number;

        constructor(name: string) {
            this.#name = name;
        }
    }
    `,
    },
    'MyClass',
  );

  expect(out).toMatchInlineSnapshot(`
    [
      {
        "description": "",
        "entries": [
          {
            "deprecated": false,
            "description": "",
            "name": "test",
            "required": true,
            "simplifiedType": "string",
            "tags": [],
            "type": "string",
          },
          {
            "deprecated": false,
            "description": "",
            "name": "age",
            "required": true,
            "simplifiedType": "number",
            "tags": [],
            "type": "number",
          },
        ],
        "id": "index.ts-MyClass",
        "name": "MyClass",
      },
    ]
  `);
});

test('interface members', async () => {
  const out = await generator.generateDocumentation(
    {
      path: 'index.ts',
      content: `
    export interface MyInterface {
        "#name": string;
        age: number
    }
    `,
    },
    'MyInterface',
  );

  expect(out).toMatchInlineSnapshot(`
    [
      {
        "description": "",
        "entries": [
          {
            "deprecated": false,
            "description": "",
            "name": "#name",
            "required": true,
            "simplifiedType": "string",
            "tags": [],
            "type": "string",
          },
          {
            "deprecated": false,
            "description": "",
            "name": "age",
            "required": true,
            "simplifiedType": "number",
            "tags": [],
            "type": "number",
          },
        ],
        "id": "index.ts-MyInterface",
        "name": "MyInterface",
      },
    ]
  `);
});

const project = await createProject({
  tsconfigPath: relative('../tsconfig.json'),
});

function getSimpleForms(fileName: string, sourceCode: string) {
  const out: string[] = [];
  const loaded = project.getSourceFile(path.resolve(fileName), sourceCode);
  if (!loaded) throw new Error(`failed to load ${fileName}`);
  const { sourceFile, project: tsProject } = loaded;
  const { checker } = tsProject;

  function visit(node: Node) {
    if (isVariableDeclaration(node)) {
      const type = checker.getTypeAtLocation(node)!;

      out.push(`Raw: ${node.getText()}
Simplified: ${getSimpleForm(type, checker)}`);
    }

    node.forEachChild(visit);
  }

  visit(sourceFile);
  return out.join('\n\n');
}

test('get simple forms', async () => {
  const sourceCode = `
  class MyClass {}

  let x: string | number | null;
  let y: { a: number } | (() => void);
  let z: Array<string>;
  let w: [string, number, "test", false];
  let v: any;
  let r: MyClass | undefined | null;
`;

  expect(getSimpleForms('example.ts', sourceCode)).toMatchInlineSnapshot(`
    "Raw: x: string | number | null
    Simplified: union

    Raw: y: { a: number } | (() => void)
    Simplified: union

    Raw: z: Array<string>
    Simplified: array

    Raw: w: [string, number, "test", false]
    Simplified: tuple

    Raw: v: any
    Simplified: any

    Raw: r: MyClass | undefined | null
    Simplified: union"
  `);
});

test('simplify boolean', async () => {
  const out = await generator.generateDocumentation(
    {
      path: 'index.ts',
      content: `export interface Props { open: boolean; enabled?: boolean; flag: boolean | null }`,
    },
    'Props',
  );

  expect(out[0].entries.map((entry) => [entry.name, entry.simplifiedType])).toEqual([
    ['open', 'boolean'],
    ['enabled', 'boolean'],
    ['flag', 'union'],
  ]);
});

test('no empty table for types that cannot be resolved', async () => {
  const table = (type: string, name = 'Props') =>
    generator.generateTypeTable({ path: relative('./fixtures/test.ts'), type, name });

  await expect(
    table(`import type { X } from 'not-installed';\nexport type Props = X;`),
  ).rejects.toThrow('is `any`');
  await expect(table('type Props = {};\ntype Other = {};')).rejects.toThrow(
    'no export named Props',
  );
});

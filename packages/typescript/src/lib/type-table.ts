import fs from 'node:fs/promises';
import type { GenerateOptions, Generator } from '@/lib/base';
import path from 'node:path';
import { generateHash } from '@/cache';

export interface BaseTypeTableProps {
  /**
   * The path to source TypeScript file.
   */
  path?: string;

  /**
   * Exported type name to generate from.
   */
  name?: string;

  /**
   * Set the type to generate from.
   *
   * When used with `name`, it generates the type with `name` as export name.
   *
   * ```ts
   * export const myName = MyType;
   * ```
   *
   * When `type` contains multiple lines, `export const` is not added.
   * You need to export it manually, and specify the type name with `name`.
   *
   * ```tsx
   * <AutoTypeTable
   *   path="./file.ts"
   *   type={`import { ReactNode } from "react"
   *   export const MyName = ReactNode`}
   *   name="MyName"
   * />
   * ```
   */
  type?: string;
}

export interface GenerateTypeTableOptions extends GenerateOptions {
  /**
   * base path to resolve `path` prop
   */
  basePath?: string;
}

export async function getTypeTableOutput(
  gen: Generator,
  { name, type, ...props }: BaseTypeTableProps,
  options?: GenerateTypeTableOptions,
) {
  const file =
    props.path && options?.basePath ? path.join(options.basePath, props.path) : props.path;
  let typeName = name;
  let content = '';

  if (file) {
    content = await fs.readFile(file, 'utf-8');
  }

  if (type && type.split('\n').length > 1) {
    content += `\n${type}`;
  } else if (type) {
    typeName ??= '$Fumadocs';
    content += `\nexport type ${typeName} = ${type}`;
  }

  const output = await gen.generateDocumentation(
    { path: file ?? 'temp.ts', content },
    typeName,
    options,
  );

  if (name && output.length === 0)
    throw new Error(`${file ?? 'The given type'} has no export named ${name}`);
  // inline types are exported under a placeholder name, the type tells them apart
  if (!name && type)
    return output.map((doc) => ({ ...doc, id: `${doc.id}-${generateHash(type)}`, name: '' }));

  return output;
}

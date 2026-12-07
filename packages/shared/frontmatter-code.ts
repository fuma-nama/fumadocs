import type { ImportDeclaration, Statement } from '@oxc-project/types';
import type { MetaData, Params } from 'fumadocs-core/source';

/** whether an MDX file has frontmatter in code, `export const frontmatter = {...}` */
export function hasFrontmatterCode(source: string): boolean {
  return /^export const frontmatter\b/m.test(source);
}

/**
 * The frontmatter in code of an ESM block, `export const frontmatter = ...`, as the module of `frontmatter(props = {})`:
 * with the imports it reads and the exports before it in the block. `remove` is what to leave out of the block.
 *
 * @param imports - the imports of the document with their code, they are hoisted
 */
export function frontmatterModule(
  block: string,
  statements: Statement[],
  imports: [ImportDeclaration, string][],
):
  | {
      module: string;
      /** the imports that the function reads */
      imports: string;
      fn: string;
      remove: [number, number];
    }
  | undefined {
  let body = '';
  const declarations: Statement[] = [];
  for (const statement of statements) {
    if (statement.type !== 'ExportNamedDeclaration' || !statement.declaration) continue;
    const { declaration } = statement;
    // the declarations of exports run without `export`, like `export const name = ...`
    body += `${block.slice(declaration.start, declaration.end)}\n`;
    declarations.push(declaration);
    if (declaration.type !== 'VariableDeclaration') continue;
    const [first, second] = declaration.declarations;
    if (first.id.type !== 'Identifier' || first.id.name !== 'frontmatter') continue;

    // only the imports it reads, the others are for the content, like components
    const names = new Set<string>();
    collectNames(declarations, names);
    let code = '';
    for (const [item, text] of imports)
      if (item.specifiers.some(({ local }) => names.has(local.name))) code += `${text}\n`;
    const fn = `(props = {}) => {\n${body}return frontmatter;\n}`;
    return {
      module: `${code}export const frontmatter = ${fn};`,
      imports: code,
      fn,
      // the other declarators of the statement stay
      remove: second ? [first.start, second.start] : [statement.start, statement.end],
    };
  }
}

function collectNames(node: unknown, out: Set<string>) {
  if (typeof node !== 'object' || node === null) return;
  // the names of JSX tags too, like `<Icon />`
  if (
    'type' in node &&
    (node.type === 'Identifier' || node.type === 'JSXIdentifier') &&
    'name' in node
  )
    out.add(node.name as string);
  for (const value of Object.values(node)) collectNames(value, out);
}

/** the exports of a meta file, a meta file in code can export a function of the params of its folder */
export interface MetaExports<Meta extends MetaData = MetaData> {
  default?: Meta | ((params: Params) => Meta);
  staticParams?: Params[];
}

/**
 * The data of a meta file from its exports: the default export, which can be a function of the params of its folder,
 * and the `staticParams` as a named export or in its data.
 */
export function metaModule<Meta extends MetaData>({
  default: data,
  staticParams = (data as MetaData | undefined)?.staticParams,
}: MetaExports<Meta>): { data: Meta; dataAt?: (params: Params) => Meta } {
  if (typeof data === 'function') return { data: { staticParams } as Meta, dataAt: data };
  return { data: (staticParams ? { ...data, staticParams } : data) as Meta };
}

import type { JsonSchema } from './types';
import { dereference } from './dereference';
import { isBinary } from './match';

export interface StringifyOptions {
  /**
   * Print the title (or the last segment of the `$ref`) of a named schema instead of its shape.
   *
   * Members of a union, array or intersection always use their alias.
   */
  alias?: boolean;
}

/**
 * Format a schema as a readable type, e.g. `array<Planet | null>`.
 */
export function stringify(value: JsonSchema, { alias = false }: StringifyOptions = {}): string {
  function union(union: readonly JsonSchema[], sep: string): string {
    const members = new Set();
    const out: string[] = [];
    let nullable = false;
    let unknown = false;

    for (const item of union) {
      const result = run(item, true);

      if (result === 'null') {
        nullable = true;
      } else if (result === 'unknown') {
        unknown = true;
      } else if (!members.has(result)) {
        out.push(result);
        members.add(result);
      }
    }

    // `unknown | null` is not only `null`
    if (nullable && (out.length > 0 || !unknown)) out.push('null');
    return out.join(sep);
  }

  function run(input: JsonSchema, alias: boolean): string {
    const rawRef =
      typeof input === 'object' && typeof input.$ref === 'string' ? input.$ref : undefined;
    const schema = dereference(input);

    if (schema === true) return 'any';
    else if (schema === false) return 'never';

    if (schema.enum?.length === 1) {
      const literal = stringifyLiteral(schema.enum[0]);
      if (literal) return literal;
    }

    if (alias) {
      if (schema.title) return schema.title;

      if (typeof rawRef === 'string') {
        const ref = rawRef.split('/');
        if (ref.length > 0) return ref[ref.length - 1];
      }
    }

    if (schema.const !== undefined) {
      const literal = stringifyLiteral(schema.const);
      if (literal) return literal;
    }

    if (Array.isArray(schema.type)) {
      return union(
        // members describe this schema's own types, not named schemas, so drop the title
        schema.type.map((type) => ({
          ...schema,
          title: undefined,
          type,
        })),
        ' | ',
      );
    }

    if (schema.type === 'array')
      return `array<${schema.items ? run(schema.items, true) : 'unknown'}>`;

    const oneOf = schema.oneOf && union(schema.oneOf, ' | ');
    const anyOf = schema.anyOf && union(schema.anyOf, ' | ');
    if (oneOf && anyOf) return `(${oneOf}) & (${anyOf})`;

    // subschemas without a type, like `{ required: ['a'] }`, leave it to the type of this schema
    const composed = oneOf || anyOf || (schema.allOf && union(schema.allOf, ' & '));
    if (composed) return composed;

    const not = schema.not ? run(schema.not, alias) : 'unknown';
    if (not !== 'unknown') return `not (${not})`;
    if (isBinary(schema)) return 'file';

    if (typeof schema.type === 'string') {
      return schema.type;
    }

    return 'unknown';
  }

  return run(value, alias);
}

function stringifyLiteral(value: unknown): string | undefined {
  if (value === null) return 'null';

  switch (typeof value) {
    case 'bigint':
    case 'boolean':
    case 'number':
    case 'string':
      return JSON.stringify(value);
  }

  return undefined;
}

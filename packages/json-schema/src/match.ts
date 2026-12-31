import { deepEqual } from './utils/deep-equal';
import { isPlainObject } from './utils/is-plain-object';
import { dereference } from './dereference';
import type { JsonSchema } from './types';

type JsonType = 'array' | 'boolean' | 'integer' | 'null' | 'number' | 'object' | 'string';

function jsonTypeOf(value: unknown): JsonType | undefined {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'string':
      return 'string';
    case 'boolean':
      return 'boolean';
    case 'number':
      return Number.isInteger(value) ? 'integer' : 'number';
    case 'object':
      return Array.isArray(value) ? 'array' : 'object';
  }
}

export function matchesType(value: unknown, type: string): boolean {
  const actual = jsonTypeOf(value);
  if (actual === undefined) return false;
  // an integer is also a valid `number`
  return actual === type || (type === 'number' && actual === 'integer');
}

const binaryMediaType =
  /^\s*(?:(?:image|audio|video)\/|application\/(?:octet-stream|pdf|zip)\s*(?:;|$))/i;

/**
 * Whether the schema describes raw binary, like a file: `format: binary` in OpenAPI 3.0, `contentMediaType` in 3.1.
 */
export function isBinary({
  type,
  format,
  contentMediaType,
  contentEncoding,
}: Exclude<JsonSchema, boolean>): boolean {
  if (type !== undefined) return type === 'string' && format === 'binary';
  return (
    contentMediaType !== undefined &&
    contentEncoding === undefined &&
    binaryMediaType.test(contentMediaType)
  );
}

/** Best-effort check of whether `value` structurally belongs to `schema`. */
export function matches(schema: JsonSchema, value: unknown): boolean {
  return match(schema, value, new Map());
}

function match(schema: JsonSchema, value: unknown, results: Map<object, boolean>): boolean {
  if (value === undefined) return false;

  const resolved = dereference(schema);
  if (typeof resolved === 'boolean') return resolved;

  let result = results.get(resolved);
  if (result === undefined) {
    // a schema still being checked matches, to end cycles
    results.set(resolved, true);
    result = matchResolved(resolved, value, results);
    results.set(resolved, result);
  }
  return result;
}

function matchResolved(
  resolved: Exclude<JsonSchema, boolean>,
  value: unknown,
  results: Map<object, boolean>,
): boolean {
  if (resolved.const !== undefined) return deepEqual(value, resolved.const);
  if (Array.isArray(resolved.enum)) return resolved.enum.some((item) => deepEqual(value, item));

  if (Array.isArray(resolved.allOf) && !resolved.allOf.every((s) => match(s, value, results))) {
    return false;
  }
  if (Array.isArray(resolved.anyOf) && !resolved.anyOf.some((s) => match(s, value, results))) {
    return false;
  }
  if (Array.isArray(resolved.oneOf) && !resolved.oneOf.some((s) => match(s, value, results))) {
    return false;
  }
  if (resolved.not !== undefined && match(resolved.not, value, results)) {
    return false;
  }

  if (resolved.type !== undefined) {
    const types = [resolved.type].flat();
    if (types.every((type) => !matchesType(value, type))) return false;
  }

  if (isPlainObject(value)) {
    // all required properties should be present
    if (
      Array.isArray(resolved.required) &&
      resolved.required.some((key) => value[key] === undefined)
    ) {
      return false;
    }

    const properties = resolved.properties ?? {};
    for (const key in properties) {
      const property = properties[key];
      if (value[key] === undefined || property === undefined) continue;
      if (!match(property, value[key], new Map())) return false;
    }
  }

  if (Array.isArray(value)) {
    const items = resolved.items;
    if (items !== undefined && typeof items !== 'boolean') {
      if (value.some((item) => !match(items, item, new Map()))) return false;
    }
  }

  return true;
}

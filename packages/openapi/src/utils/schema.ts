import type {
  ExampleObject,
  HttpMethods,
  MediaTypeObject,
  OperationObject,
  PathItemObject,
  TagObject,
} from '@/types';
import { idToTitle } from 'shared-api/utils/id-to-title';
import { dereference } from '@fumadocs/json-schema';
import { getRaw } from '@scalar/json-magic/magic-proxy';

/** the operation fields of a Path Item, in the order of pages */
export const methodKeys = [
  'get',
  'query',
  'post',
  'patch',
  'delete',
  'head',
  'put',
  'options',
  'trace',
] as const satisfies readonly HttpMethods[];

export function getPreferredType(body: Record<string, unknown>): string | undefined {
  if ('application/json' in body) return 'application/json';

  return Object.keys(body)[0];
}

export function getTagDisplayName(tag: TagObject): string {
  if ('x-displayName' in tag && typeof tag['x-displayName'] === 'string')
    return tag['x-displayName'];

  if (tag.summary) return tag.summary;
  return idToTitle(tag.name!);
}

export function getOperationTitle(
  operation: OperationObject,
  pathItem: PathItemObject,
  path: string,
): string {
  return (
    operation.summary ||
    pathItem.summary ||
    (operation.operationId ? idToTitle(operation.operationId) : path)
  );
}

interface ExampleLike {
  example?: unknown;
  examples?: {
    [media: string]: ExampleObject;
  };
  content?: {
    [media: string]: MediaTypeObject;
  };
}

export function pickExample(value: ExampleLike): unknown | undefined {
  // `getRaw` unwraps magic proxies, example values must be plain objects
  if (value.example !== undefined) {
    return getRaw(value.example);
  }

  if (value.content) {
    const type = getPreferredType(value.content);
    const content = type ? dereference(value.content[type]) : undefined;

    if (type && content) {
      const example = value.examples?.[type];
      const out =
        (example !== undefined ? getExampleValue(dereference(example)) : undefined) ??
        pickExample(content);
      if (out !== undefined) return out;
    }
  }

  if (value.examples) {
    const examples = Object.values(value.examples);
    if (examples.length > 0) return getExampleValue(dereference(examples[0]));
  }
}

/** the value of an Example Object, `dataValue` since OpenAPI 3.2 */
export function getExampleValue(example: ExampleObject): unknown {
  return getRaw(example.dataValue !== undefined ? example.dataValue : example.value);
}

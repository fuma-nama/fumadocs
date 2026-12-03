import { encodeRequestData } from '@/requests/media/encode';
import type { RawRequestData, RequestData } from '@/requests/types';
import type { HttpMethods, ParameterObject, RequestBodyObject } from '@/types';
import type { MediaAdapter } from '@/requests/media/adapter';
import { getExampleValue, getPreferredType, pickExample } from '@/utils/schema';
import type { JsonSchema } from '@fumadocs/json-schema';
import { sample } from '@fumadocs/json-schema';
import { dereference } from '@fumadocs/json-schema';
import { getRaw } from '@scalar/json-magic/magic-proxy';

export interface ExampleRequestItem {
  id: string;
  name: string;
  description?: string;
  data: RawRequestData;
  encoded: RequestData;
}

export function getExampleRequests({
  path,
  method,
  mediaAdapters,
  requestBody,
  parameters,
  auth = (data) => data,
}: {
  path: string;
  method: HttpMethods;
  /** resolved request body of the operation */
  requestBody?: RequestBodyObject;
  /** resolved parameters of the operation */
  parameters: ParameterObject[];
  mediaAdapters: Record<string, MediaAdapter>;
  /** write auth into the encoded request, like the default values of auth fields */
  auth?: (data: RawRequestData) => RawRequestData;
}): ExampleRequestItem[] {
  const media = requestBody?.content ? getPreferredType(requestBody.content) : null;
  const bodyOfType = media ? dereference(requestBody!.content![media]) : null;

  if (bodyOfType?.examples) {
    const result: ExampleRequestItem[] = [];

    for (const [key, item] of Object.entries(bodyOfType.examples)) {
      const { summary, description } = dereference(item);
      const data = getRequestData({
        path,
        body: requestBody,
        parameters,
        sampleKey: key,
        method,
      });

      result.push({
        id: key,
        name: summary || key,
        description,
        data,
        encoded: encodeRequestData(auth(data), mediaAdapters, parameters),
      });
    }

    if (result.length > 0) return result;
  }

  const data = getRequestData({ path, body: requestBody, method, parameters });
  const schema = dereference(bodyOfType?.schema);
  return [
    {
      id: '_default',
      name: 'Default',
      description: typeof schema === 'object' ? schema.description : undefined,
      data,
      encoded: encodeRequestData(auth(data), mediaAdapters, parameters),
    },
  ];
}

function getRequestData({
  method,
  path,
  parameters,
  sampleKey,
  body,
}: {
  path: string;
  sampleKey?: string;
  method: HttpMethods;
  parameters: ParameterObject[];
  body?: RequestBodyObject;
}): RawRequestData {
  const result: RawRequestData = {
    path: {},
    cookie: {},
    header: {},
    query: {},
    method: method,
  };

  for (const param of parameters) {
    // a parameter example under the same key as the request body example belongs to it
    const keyed =
      sampleKey !== undefined && param.examples && Object.hasOwn(param.examples, sampleKey)
        ? param.examples[sampleKey]
        : undefined;
    let value =
      keyed !== undefined ? getExampleValue(dereference(keyed)) : pickExample(param as never);

    if (value === undefined && param.required) {
      if (param.schema) {
        value = sample(param.schema);
      } else if (param.content) {
        const type = getPreferredType(param.content);
        const content = type ? dereference(param.content[type]) : undefined;
        if (!content || !content.schema)
          throw new Error(
            `Cannot find "${param.name}" parameter info for media type "${type}" in ${path} ${method}`,
          );

        value = sample(content.schema as JsonSchema);
      }
    }

    switch (param.in) {
      case 'cookie':
        result.cookie[param.name!] = value;
        break;
      case 'header':
        result.header[param.name!] = value;
        break;
      case 'query':
        result.query[param.name!] = value;
        break;
      default:
        result.path[param.name!] = value;
    }
  }

  if (body?.content) {
    const type = getPreferredType(body.content);
    if (!type) throw new Error(`Cannot find body schema for ${path} ${method}: missing media type`);
    result.bodyMediaType = type as RawRequestData['bodyMediaType'];
    const bodyOfType = dereference(body.content[type]);

    if (bodyOfType.examples && sampleKey !== undefined) {
      result.body = getExampleValue(dereference(bodyOfType.examples[sampleKey]));
    } else if (bodyOfType.example !== undefined) {
      result.body = getRaw(bodyOfType.example);
    } else {
      result.body = sample(bodyOfType?.schema ?? {}, {
        // read-only properties are only in responses
        skipReadOnly: true,
        skipNonRequired: true,
      });
    }
  }

  return result;
}

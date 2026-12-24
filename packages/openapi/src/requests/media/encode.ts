import type { MediaAdapter } from '@/requests/media/adapter';
import { resolveMediaAdapter } from '@/requests/media/resolve-adapter';
import type { ParameterObject } from '@/types';
import type { RawRequestData, RequestData } from '@/requests/types';

export interface EncodedParameter {
  readonly value: string;
}

export interface EncodedParameterMultiple {
  readonly values: string[];
}

/**
 * serialize parameters, see https://swagger.io/docs/specification/v3_0/serialization.
 */
export function encodeRequestData(
  from: RawRequestData,
  adapters: Record<string, MediaAdapter>,
  parameters: ParameterObject[] = [],
): RequestData {
  const result: RequestData = {
    method: from.method,
    body: from.body,
    bodyMediaType: from.bodyMediaType,
    cookie: {},
    header: {},
    path: {},
    query: {},
  };

  for (const type of ['cookie', 'query', 'header', 'path'] as const) {
    for (const key in from[type]) {
      const raw = from[type][key];
      if (raw == null) continue;

      const field: ParameterObject = parameters.find((p) => p.name === key && p.in === type) ?? {
        name: key,
        in: type,
      };

      const encoder = getMediaEncoder(field, adapters);
      if (encoder) {
        if (type === 'query') result[type][key] = { values: [encoder(raw)] };
        else if (type === 'path') result[type][key] = { value: encodeURIComponent(encoder(raw)) };
        else result[type][key] = { value: encoder(raw) };
        continue;
      }

      const value = encodeMembers(raw);
      switch (type) {
        case 'path':
          serializePathParameter(field, encodePathMembers(value), result.path);
          break;
        case 'query':
          serializeQueryParameter(field, value, result.query);
          break;
        case 'header': {
          result.header[key] = {
            value: serializeSimple(value, field.explode ?? false),
          };
          break;
        }
        case 'cookie':
          serializeCookieParameter(field, value, result.cookie);
          break;
      }
    }
  }

  return result;
}

function getMediaEncoder(field: ParameterObject, adapters: Record<string, MediaAdapter>) {
  if (!field.content) return;

  for (const k in field.content) {
    const adapter = resolveMediaAdapter(k, adapters);
    if (adapter) {
      return (v: unknown) => String(adapter.encode({ body: v }));
    }
  }
}

/**
 * Styles only define one level of values, nested objects are JSON like in Swagger UI. Unset members are left out.
 */
function encodeMembers(value: NonNullable<unknown>): NonNullable<unknown> {
  if (Array.isArray(value)) return encodeItems(value);
  if (typeof value !== 'object') return value;

  return Object.fromEntries(
    Object.entries(value).flatMap(([k, v]) => (v == null ? [] : [[k, encodeMember(v)]])),
  );
}

function encodeItems(items: unknown[]): unknown[] {
  return items.filter((item) => item != null).map(encodeMember);
}

function encodeMember(value: unknown): unknown {
  if (Array.isArray(value)) return encodeItems(value);
  return typeof value === 'object' && value !== null ? JSON.stringify(value) : value;
}

function serializeSimple(value: NonNullable<unknown>, explode: boolean): string {
  if (Array.isArray(value)) {
    return value.join(',');
  }
  if (typeof value === 'object') {
    return explode
      ? Object.entries(value)
          .map(([k, v]) => `${k}=${v}`)
          .join(',')
      : Object.entries(value).flat().join(',');
  }
  return String(value);
}

/** the delimiters a style adds stay literal, so only the members are encoded (RFC 6570) */
function encodePathMembers(value: NonNullable<unknown>): NonNullable<unknown> {
  if (Array.isArray(value)) return value.map((item) => encodeURIComponent(String(item)));
  if (typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [encodeURIComponent(k), encodeURIComponent(String(v))]),
    );
  return encodeURIComponent(String(value));
}

function serializePathParameter(
  field: ParameterObject,
  value: NonNullable<unknown>,
  // write output
  output: Record<string, EncodedParameter>,
): void {
  const { explode = false, name } = field;

  switch (field.style) {
    case 'label':
      if (Array.isArray(value)) {
        output[field.name!] = {
          value: '.' + value.join(explode ? '.' : ','),
        };
        break;
      }
      if (typeof value === 'object') {
        output[field.name!] = {
          value:
            '.' +
            (explode
              ? Object.entries(value)
                  .map(([k, v]) => `${k}=${v}`)
                  .join('.')
              : Object.entries(value).flat().join(',')),
        };
        break;
      }
      output[field.name!] = {
        value: `.${value}`,
      };
      break;
    case 'matrix': {
      const specifier = `;${name}=`;

      if (Array.isArray(value)) {
        output[field.name!] = {
          value: explode
            ? `${specifier}${value.join(specifier)}`
            : `${specifier}${value.join(',')}`,
        };
        break;
      }
      if (typeof value === 'object') {
        output[field.name!] = {
          value: explode
            ? Object.entries(value)
                .map(([k, v]) => `;${k}=${v}`)
                .join('')
            : specifier + Object.entries(value).flat().join(','),
        };
        break;
      }

      output[field.name!] = {
        value: `${specifier}${value}`,
      };
      break;
    }
    // simple
    default:
      output[field.name!] = {
        value: serializeSimple(value, explode),
      };
  }
}

function serializeQueryParameter(
  field: ParameterObject,
  value: NonNullable<unknown>,
  // write output
  output: Record<string, EncodedParameterMultiple>,
): void {
  // `explode` defaults to true only for the `form` style
  const { style = 'form', explode = style === 'form' } = field;
  const delimiter = style === 'pipeDelimited' ? '|' : style === 'spaceDelimited' ? ' ' : ',';

  if (style === 'deepObject' && !Array.isArray(value) && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      output[`${field.name}[${k}]`] = {
        // note: the behaviour of nested array is undefined, we do this to avoid edge cases
        values: Array.isArray(v) ? v : [String(v)],
      };
    }
    return;
  }

  if (Array.isArray(value)) {
    output[field.name!] = {
      values: explode ? value : [value.join(delimiter)],
    };
    return;
  }

  if (typeof value === 'object' && explode) {
    for (const [k, v] of Object.entries(value)) {
      output[k] = {
        values: [String(v)],
      };
    }
    return;
  }

  if (typeof value === 'object') {
    output[field.name!] = {
      values: [Object.entries(value).flat().join(delimiter)],
    };
    return;
  }

  output[field.name!] = {
    values: [String(value)],
  };
}

function serializeCookieParameter(
  field: ParameterObject,
  value: NonNullable<unknown>,
  // write output
  output: Record<string, EncodedParameter>,
) {
  const { name, style, explode = true } = field;
  // `style: cookie` takes values as given, `form` (the default) percent-encodes them
  const encode = style === 'cookie' ? String : (v: unknown) => encodeURIComponent(String(v));

  if (typeof value !== 'object') {
    output[name!] = { value: encode(value) };
  } else if (!explode) {
    output[name!] = {
      value: Array.isArray(value)
        ? value.map(encode).join(',')
        : Object.entries(value)
            .map(([k, v]) => `${encode(k)},${encode(v)}`)
            .join(','),
    };
  } else if (style === 'cookie' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) output[k] = { value: encode(v) };
  } else {
    // each cookie is written as `name=value`, so the pairs after the first go into its value
    const [first, ...rest]: [string, unknown][] = Array.isArray(value)
      ? value.map((v) => [name!, v])
      : Object.entries(value).map(([k, v]) => [encode(k), v]);
    if (!first) return;

    let out = encode(first[1]);
    for (const [k, v] of rest) out += `${style === 'cookie' ? '; ' : '&'}${k}=${encode(v)}`;
    output[first[0]] = { value: out };
  }
}

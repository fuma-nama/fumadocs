import type { ReactNode } from 'react';
import { fromTranslations } from '@fuma-translate/react';
import { dereference, type JsonSchema, mergeAllOf, stringify } from './index';

/** a labelled value, a labelled list of values, a custom node, or a schema to open */
export type InfoTag = (
  | {
      label: ReactNode;
      value: ReactNode;
      /** render as a block instead of inline */
      block?: boolean;
      /** the value is prose, like a Markdown description */
      prose?: boolean;
    }
  | { label: ReactNode; list: (string | { value: string; description: ReactNode })[] }
  | { node: ReactNode }
  | {
      label: ReactNode;
      value?: ReactNode;
      /** opens the schema `$ref` like the type of a property named `name` */
      open: { name: string; $ref: string };
    }
) & {
  /**
   * identifies the tag, the tags of `generateSchemaUI()` have `pattern`, `format`, `multipleOf`,
   * `range`, `length`, `properties`, `items`, `enum`, `default` or `examples`
   */
  id?: string;
};

export interface FieldBase {
  description?: ReactNode;
  infoTags?: InfoTag[];

  typeName: string;
  aliasName: string;

  deprecated?: boolean;
}

export interface SchemaDataObjectProperty {
  name: string;
  $type: string;
  required: boolean;
}

export type SchemaData = FieldBase &
  (
    | {
        type: 'primitive';
        /** its JSON Schema type, like `string`, unset for schemas of any type */
        primitive?: string;
      }
    | {
        type: 'object';
        props: SchemaDataObjectProperty[];
      }
    | {
        type: 'array';
        item: {
          $type: string;
        };
      }
    | {
        type: 'or';
        items: {
          name: string;
          $type: string;
        }[];
      }
    | {
        type: 'and';
        items: {
          name: string;
          $type: string;
        }[];
      }
  );

export interface SchemaUIGeneratedData {
  $root: string;
  /** the data of schemas by ID, generated when first read */
  refs: Record<string, SchemaData>;
}

export interface GenerateSchemaUIOptions {
  root: JsonSchema;
  renderMarkdown: (md: string) => ReactNode;
  renderCodeblock: (opts: { lang: string; code: string }) => ReactNode;

  /**
   * include read only props
   */
  readOnly?: boolean;
  /**
   * include write only props
   */
  writeOnly?: boolean;

  /**
   * Show example values as tags
   *
   * @default false
   */
  showExample?: boolean;
  translations?: Partial<Record<string, string>>;

  /**
   * Change the data of a schema before it renders, like its info tags.
   *
   * @param ctx.schema - the schema, dereferenced with its `allOf` merged
   */
  transform?: (
    data: SchemaData,
    ctx: Pick<GenerateSchemaUIOptions, 'renderMarkdown' | 'renderCodeblock'> & {
      schema: JsonSchema;
    },
  ) => SchemaData;
}

/** descriptions of enum values by value or index, read by Redoc and Scalar */
type EnumDescriptions = Record<string, string> | string[];

export function generateSchemaUI({
  root,
  renderMarkdown,
  renderCodeblock,
  readOnly = false,
  writeOnly = false,
  showExample = false,
  translations = {},
  transform,
}: GenerateSchemaUIOptions): SchemaUIGeneratedData {
  const t = fromTranslations(translations, { note: 'schema UI' });
  const schemas = new Map<string, JsonSchema>();
  /** merged `allOf` of schemas, read by both their visibility and their data */
  const merged = new WeakMap<object, JsonSchema>();
  // a UI only reads the schemas it shows
  const refs = new Proxy<Record<string, SchemaData>>(
    {},
    {
      get(generated, id) {
        if (typeof id === 'string' && !(id in generated)) {
          const raw = schemas.get(id);
          if (raw !== undefined) {
            const data = generate(id, raw);
            generated[id] = transform
              ? transform(data, { schema: merge(raw), renderMarkdown, renderCodeblock })
              : data;
          }
        }
        return Reflect.get(generated, id);
      },
    },
  );

  function generateInfoTags(
    schema: Exclude<JsonSchema, boolean> & {
      'x-enumDescriptions'?: EnumDescriptions;
      'x-enum-descriptions'?: EnumDescriptions;
    },
  ) {
    const inlines: InfoTag[] = [];
    const blocks: InfoTag[] = [];

    if (schema.pattern) {
      inlines.push({ id: 'pattern', label: t('Match'), value: schema.pattern });
    }

    if (schema.format) {
      inlines.push({ id: 'format', label: t('Format'), value: schema.format });
    }

    if (schema.multipleOf) {
      inlines.push({ id: 'multipleOf', label: t('Multiple Of'), value: schema.multipleOf });
    }

    let range = formatRange(
      'value',
      schema.minimum,
      schema.exclusiveMinimum,
      schema.maximum,
      schema.exclusiveMaximum,
    );
    if (range) {
      inlines.push({ id: 'range', label: t('Range'), value: range });
    }

    range = formatRange('length', schema.minLength, undefined, schema.maxLength, undefined);
    if (range) {
      inlines.push({ id: 'length', label: t('Length'), value: range });
    }

    range = formatRange(
      'properties',
      schema.minProperties,
      undefined,
      schema.maxProperties,
      undefined,
    );
    if (range) {
      inlines.push({ id: 'properties', label: t('Properties'), value: range });
    }

    range = formatRange('items', schema.minItems, undefined, schema.maxItems, undefined);
    if (range) {
      inlines.push({ id: 'items', label: t('Items'), value: range });
    }

    if (schema.enum && schema.enum.length > 0) {
      const descriptions = schema['x-enumDescriptions'] ?? schema['x-enum-descriptions'];
      blocks.push({
        id: 'enum',
        label: t('Value in'),
        list: schema.enum.map((value, i) => {
          const code = JSON.stringify(value, null, 2);
          const description = Array.isArray(descriptions)
            ? descriptions[i]
            : descriptions?.[String(value)];
          // a key like `constructor` reads the prototype
          if (typeof description !== 'string') return code;
          return { value: code, description: renderMarkdown(description) };
        }),
      });
    }

    if (schema.default !== undefined) {
      const defaultCode = JSON.stringify(schema.default, null, 2);
      if (defaultCode.includes('\n')) {
        blocks.push({
          id: 'default',
          label: t('Default'),
          block: true,
          value: renderCodeblock({ lang: 'json', code: defaultCode }),
        });
      } else {
        inlines.push({ id: 'default', label: t('Default'), value: defaultCode });
      }
    }

    if (showExample && schema.examples) {
      for (const example of schema.examples) {
        const code = JSON.stringify(example, null, 2);

        if (code.includes('\n')) {
          blocks.push({
            id: 'examples',
            label: t('Example'),
            block: true,
            value: renderCodeblock({ lang: 'json', code }),
          });

          continue;
        }

        inlines.push({ id: 'examples', label: t('Example'), value: code });
      }
    }

    return [...inlines, ...blocks];
  }

  /**
   * Add a schema to `refs`, a schema without `$ref` is identified by its position under the parent,
   * so links to it don't depend on the schemas opened before.
   */
  function add(raw: JsonSchema, position: string): string {
    const id =
      typeof raw === 'boolean' ? String(raw) : typeof raw.$ref === 'string' ? raw.$ref : position;
    schemas.set(id, raw);
    return id;
  }

  function merge(raw: JsonSchema): JsonSchema {
    const schema = dereference(raw);
    if (typeof schema === 'boolean' || !schema.allOf) return schema;
    let out = merged.get(schema);
    if (out === undefined) merged.set(schema, (out = mergeAllOf(schema)));
    return out;
  }

  function isVisible(raw: JsonSchema): boolean {
    const schema = merge(raw);
    if (typeof schema === 'boolean') return true;
    if (schema.writeOnly) return writeOnly;
    if (schema.readOnly) return readOnly;
    return true;
  }

  function base(raw: JsonSchema): FieldBase {
    const schema = dereference(raw);
    if (typeof schema === 'boolean') {
      const name = schema ? 'any' : 'never';
      return {
        typeName: name,
        aliasName: name,
      };
    }

    return {
      description: schema.description ? renderMarkdown(schema.description) : undefined,
      infoTags: generateInfoTags(schema),
      typeName: stringify(raw),
      aliasName: stringify(raw, { alias: true }),
      deprecated: schema.deprecated,
    };
  }

  function generate(id: string, raw: JsonSchema): SchemaData {
    const schema = dereference(raw);
    if (typeof schema === 'boolean') return { type: 'primitive', ...base(raw) };

    if (Array.isArray(schema.type)) {
      const items: { name: string; $type: string }[] = [];
      for (const type of schema.type) {
        const $type = `${id}_type:${type}`;
        schemas.set($type, { ...schema, type });
        items.push({ name: type, $type });
      }
      return { type: 'or', items, ...base(raw) };
    }

    if (schema.oneOf && schema.anyOf) {
      const items: { name: string; $type: string }[] = [];
      for (const omit of ['anyOf', 'oneOf'] as const) {
        const $type = `${id}_omit:${omit}`;
        schemas.set($type, { ...schema, [omit]: undefined });
        items.push({ name: refs[$type].aliasName, $type });
      }
      return { type: 'and', items, ...base(raw) };
    }

    // display both `oneOf` & `anyOf` as OR for simplified overview
    const union = schema.oneOf ?? schema.anyOf;
    if (union) {
      const items: { name: string; $type: string }[] = [];
      for (const [i, rawItem] of union.entries()) {
        if (!rawItem || typeof rawItem !== 'object' || !isVisible(rawItem)) continue;
        const item = dereference(rawItem);
        if (typeof item !== 'object') continue;
        const $type = `${id}_extends:${typeof rawItem.$ref === 'string' ? rawItem.$ref : i}`;

        schemas.set($type, {
          ...schema,
          oneOf: undefined,
          anyOf: undefined,
          ...item,
          properties: {
            ...schema.properties,
            ...item.properties,
          },
          required: [...(schema.required ?? []), ...(item.required ?? [])],
        });
        items.push({ $type, name: stringify(rawItem, { alias: true }) });
      }
      return { type: 'or', items, ...base(raw) };
    }

    if (schema.allOf) return generate(id, merge(schema));

    if (schema.type === 'object') {
      const { properties = {}, patternProperties, additionalProperties } = schema;
      const entries = Object.entries(properties);
      if (patternProperties) entries.push(...Object.entries(patternProperties));

      const props: SchemaDataObjectProperty[] = [];
      for (const [i, [key, prop]] of entries.entries()) {
        if (!prop || !isVisible(prop)) continue;
        props.push({
          $type: add(prop, `${id}#${i}`),
          name: key,
          required: schema.required?.includes(key) ?? false,
        });
      }

      if (additionalProperties && isVisible(additionalProperties)) {
        props.push({
          $type: add(additionalProperties, `${id}#*`),
          name: '[key: string]',
          required: false,
        });
      }
      return { type: 'object', props, ...base(raw) };
    }

    if (schema.type === 'array') {
      return {
        type: 'array',
        item: { $type: add(schema.items ?? true, `${id}#items`) },
        ...base(raw),
      };
    }

    return {
      type: 'primitive',
      primitive: typeof schema.type === 'string' ? schema.type : undefined,
      ...base(raw),
    };
  }

  return {
    refs,
    $root: add(root, '__root'),
  };
}

function formatRange(
  value: string,
  min: number | undefined,
  exclusiveMin: number | undefined,
  max: number | undefined,
  exclusiveMax: number | undefined,
) {
  const out: string[] = [];
  if (min !== undefined) {
    out.push(`${min} <=`);
  } else if (exclusiveMin !== undefined) {
    out.push(`${exclusiveMin} <`);
  }

  out.push(value);
  if (max !== undefined) {
    out.push(`<= ${max}`);
  } else if (exclusiveMax !== undefined) {
    out.push(`< ${exclusiveMax}`);
  }
  if (out.length > 1) return out.join(' ');
}

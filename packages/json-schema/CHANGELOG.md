## @fumadocs/json-schema@0.3.16

### Show files of OpenAPI 3.0 as files again

- `format: binary` fields have a file input in the playground, are typed `file`, and are part of code examples.

### Print the type of schemas with untyped subschemas

- An object with `anyOf: [{ required: [...] }]` or `not: { required: [...] }` prints `object` instead of an empty or unknown type name.
- `Any | None` of Pydantic prints `unknown` instead of `null`.

## @fumadocs/json-schema@0.3.15

### Keep required properties of composed schemas in request examples

- Request body examples include properties that another member of `allOf`, `oneOf` or `anyOf` requires, like `allOf: [Base, { required: ['name'] }]`.

## @fumadocs/json-schema@0.3.14

### Sample `allOf` values with every member

- A member of `allOf` that only adds a description or a bound no longer resets the sample of numbers, strings and arrays.

## @fumadocs/json-schema@0.3.13

### Sample `$ref`s with a bare `%`

- Keep a `$ref` like `#/$defs/100%` as written instead of throwing a `URIError` while generating examples.

## @fumadocs/json-schema@0.3.12

### Customize the data of Schema UI

- Add a `schemaUI.transform` option to change the data of each schema before it renders, with the schema itself.
- Info tags of keywords have an `id`, like `range` or `enum`, to find them without their translated labels.
- Enum values show their descriptions from `x-enumDescriptions` or `x-enum-descriptions`.
- Enums of more than 12 values show the first 8, with a button to show the rest.

## @fumadocs/json-schema@0.3.11

### Keep declared fields in object examples

- Examples with additional properties use names that do not overwrite declared fields.

### Generate integers for fractional bounds

- Integer examples stay within inclusive minimum and maximum bounds when a bound is fractional.

### Keep sampled numbers within all bounds

- Number samples satisfy every bound when a schema mixes inclusive and exclusive limits.

### Honor `minItems` in array samples without an item schema

- Example arrays without an item schema contain the minimum number of values.
- Items after the `prefixItems` of a tuple follow its `items` schema.

## @fumadocs/json-schema@0.3.10

### Shared schemas in unions

- Fix `matches()` accepting a value that a schema shared by several union members rejects.

## @fumadocs/json-schema@0.3.9

### Print `const` values in type names

- Schemas with `const`, like `oneOf: [{ const: 'asc' }, { const: 'desc' }]`, print `"asc" | "desc"` instead of an empty type.

## @fumadocs/json-schema@0.3.8

### Sample a primitive `$ref` in `allOf`

- Sample `{ allOf: [{ $ref }] }` of a string or number schema as its type instead of `null`.

### Print the types of a titled `type` array

- `stringify()` prints `{ title: 'Age', type: ['integer', 'null'] }` as `integer | null` instead of `Age`.

### Respect `maxProperties` in map samples

- Sample at most `maxProperties` entries of an object with only `additionalProperties`.

### Sample numbers inside exclusive bounds

- Sampled numbers stay inside narrow exclusive ranges, like `exclusiveMinimum: 0.1` with `exclusiveMaximum: 0.9`.

## @fumadocs/json-schema@0.3.7

### Type labels by type

- `SchemaData` of primitives keeps their JSON Schema type in `primitive`.
- Type labels of the Schema UI have a `data-type` attribute, like `string` or `object`, for styling them by type.

### Keep the parent's `required` in `oneOf`/`anyOf` variants

A `oneOf`/`anyOf` variant in the Schema UI takes the properties of its parent schema, and now its `required` list as well, so a required parent property is no longer shown as optional in each variant.

## @fumadocs/json-schema@0.3.6

### Fix playground crash on free-form JSON request bodies

- The playground no longer crashes with free-form JSON request bodies.

## @fumadocs/json-schema@0.3.5

### Schema UI links through unions

Copied property links restore the selected `oneOf`/`anyOf` members and the schemas opened from them again, instead of staying at the root.

Fix [#3732](https://github.com/fuma-nama/fumadocs/issues/3732)

## @fumadocs/json-schema@0.3.4

### Recursive schemas in `mergeAllOf()`

- Recursive schemas no longer overflow, e.g. subtypes that extend a parent listing them in `oneOf` merge to the parent's keywords and their own.
- Nested schemas defined by multiple members, like a property, are combined with `allOf` and merged when read.
- Keywords of a composed schema win over its members, including `readOnly` and `writeOnly`.

Fix [#3724](https://github.com/fuma-nama/fumadocs/issues/3724)

## @fumadocs/json-schema@0.3.3

### Info tags that open schemas

- An `InfoTag` with `open: { name, $ref }` opens the schema `$ref` in Schema UI, like the type of a property.

## @fumadocs/json-schema@0.3.2

### Support `__proto__` as a property name

- Fields named `__proto__` are stored as own properties, instead of changing the prototype of their parent object.
- Samples and merged schemas keep properties named `__proto__`, `constructor` and `prototype`.

## @fumadocs/json-schema@0.3.1

### Faster API pages and search indexes

- Schema UI generates the schemas it shows when they open, instead of every schema reachable from the root.
- Inline schemas are identified by their position, links to their properties copied before this version no longer open them.
- TypeScript definitions of bodies are generated when copied.
- Search indexes take breadcrumbs from one walk of the page tree, instead of a search for each page.

## @fumadocs/json-schema@0.3.0

### Headless Schema UI

`<SchemaUIProvider />` from `@fumadocs/json-schema/react/client` holds the state of a Schema UI: the schemas opened from properties, the selected members of unions, and links to a property. `useSchemaUI()` reads and navigates it.

The Schema UI installed with Fumadocs CLI (`api-docs/schema`) is built on it, so the installed code is only UI.

## @fumadocs/json-schema@0.2.0

### JSON Schema toolkit

#### `@fumadocs/json-schema`

The JSON Schema utilities of API pages are now their own package, with no Fumadocs dependencies:

```ts
import { dereference, matches, mergeAllOf, sample, stringify } from '@fumadocs/json-schema';
import { bundle } from '@fumadocs/json-schema/bundle';
```

`bundle()` is a separate entry because it reads files and URLs, everything else runs in the browser.

`@fumadocs/json-schema/react` renders a schema into the data an API page draws: `generateSchemaUI()` with the `SchemaData` and `InfoTag` types. It was in the Schema UI before, where every install copied it. A labelled tag can be `prose`, for values like a Markdown deprecation reason.

They were `@fumadocs/api-docs/schema/*` before, and the API was cleaned up while moving:

| Before                                         | Now                                    |
| ---------------------------------------------- | -------------------------------------- |
| `ParsedSchema`                                 | `JsonSchema`                           |
| `NoReference` / `NoReferenceSwallow`           | `Dereferenced` / `DereferencedShallow` |
| `dereferenceShallow(schema)`                   | `dereference(schema)`                  |
| `matchesSchema(schema, value)`                 | `matches(schema, value)`               |
| `typeMatches(value, type)`                     | `matchesType(value, type)`             |
| `schemaToString(schema, FormatFlags.UseAlias)` | `stringify(schema, { alias: true })`   |

#### Trim code usages and TypeScript definitions

`createOpenAPIBaseRenderer()` from `fumadocs-openapi` registers no code usage generators and no TypeScript definitions, so a page built on it bundles only what you pass:

```tsx
import { createCodeUsageGeneratorRegistry } from 'fumadocs-openapi/requests/generators';
import { curl } from 'fumadocs-openapi/requests/generators/curl';

createOpenAPIBaseRenderer({
  shiki,
  codeUsages: createCodeUsageGeneratorRegistry().register(curl),
  components: { ... },
});
```

`createOpenAPIRenderer()` and `fumadocs-openapi/ui` register every language and TypeScript definitions for you.

#### Remove `useStorageKey()`

The hook returned `(name) => storageKeyPrefix + name`. Read the prefix from the page instead:

```tsx
const { storageKeyPrefix } = useOpenAPI();
localStorage.getItem(`${storageKeyPrefix}my-key`);
```

`useAsyncAPI()` works the same way.

#### `@fumadocs/api-docs` is no longer published

It held the UI the integrations share, and that UI is now either bundled into them or installed with Fumadocs CLI, so nothing imports it by name any more. If you imported it directly:

| Before                                     | Now                                                  |
| ------------------------------------------ | ---------------------------------------------------- |
| `@fumadocs/api-docs/schema/*`              | `@fumadocs/json-schema`                              |
| `@fumadocs/api-docs/components/schema*`    | `npx @fumadocs/cli add fumadocs/api-docs/schema`     |
| `@fumadocs/api-docs/components/*` (the UI) | installed with the component that uses it            |
| `@fumadocs/api-docs/i18n`                  | the integration's own `Translations` covers its keys |
| `@fumadocs/api-docs/css/preset.css`        | already included by the integration's preset         |

The CLI namespace is unchanged, `fumadocs/api-docs/schema` still installs the Schema UI.

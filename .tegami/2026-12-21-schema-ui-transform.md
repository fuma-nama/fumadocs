---
packages:
  '@fumadocs/json-schema': patch
  'fumadocs-openapi': patch
  '@fumadocs/asyncapi': patch
---

### Customize the data of Schema UI

- Add a `schemaUI.transform` option to change the data of each schema before it renders, with the schema itself.
- Info tags of keywords have an `id`, like `range` or `enum`, to find them without their translated labels.
- Enum values show their descriptions from `x-enumDescriptions` or `x-enum-descriptions`.
- Enums of more than 12 values show the first 8, with a button to show the rest.

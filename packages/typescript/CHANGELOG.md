## fumadocs-typescript@6.0.3

### Sätteri type tables

- Keep parameter names and descriptions separate when `@param` has no hyphen.
- Export `parseTags()` from `fumadocs-typescript`, `@fumadocs/satteri` needs its version 6.0.3 or later.

### Type table search results

- Link search results to the right prop when `<auto-type-table>` has a custom ID.

## fumadocs-typescript@6.0.2

### Report types that can't be resolved

- A type whose import can't be found is an error instead of an empty table.
- The error for a missing type says that the file has no export with its name.

## fumadocs-typescript@6.0.1

### TypeScript 7.1

- Twoslash, type tables and story controls run on the stable `typescript@7.1`, instead of `7.1.0-beta`.
- The Twoslash hover text of members and generic calls matches TypeScript's quick info, like `(property) Box<string>.value` and `function pick<readonly ["x"]>(values: readonly ["x"])`.

## fumadocs-typescript@6.0.0

### Removed deprecated APIs

- TypeScript: replaced the `shiki` option with `highlighter`.

### Highlights replaces Shiki

- Code is highlighted with [Highlights](https://diffs.com/highlights) instead of Shiki, which is no longer installed.
- `rehypeCode` keeps its options, including `theme`, `themes`, `defaultColor`, `fallbackLanguage`, `langAlias`, and Shiki `transformers`.
- Removed `lazy` and `engine` from `rehypeCode`, along with Shiki TextMate themes and grammars (`langs` now takes custom Highlights `Language` objects): use Shiki through `createShikiHighlighter()` to keep TextMate themes or grammars.
- `createShikiHighlighter()` from `fumadocs-core/highlight/shiki` needs `shiki` installed, and takes your own Shiki instance.
- Removed `getHighlighter()`, `createShikiFactory()`, `highlight/shiki/full`, `highlight/shiki/react` and `highlight/client`: use `createHighlights()`, or Shiki's `createHighlighter()` with `createShikiHighlighter()`.
- `createHighlights()` loads only the languages in use, also in the browser: call `loadLanguage()` before `codeToHast()`.
- `createHighlights()` passes its options to Highlights (`theme`, `themes`, `defaultColor`, `cssVariablePrefix`, `tokenizeMaxLineLength`, `langs`), accepts theme names or `@pierre/highlights` theme objects, and renames `shikiTransformers` to `transformers`.
- `highlight()`, `highlightHast()` and `ServerCodeBlock` accept `HighlightsOptions` directly or a `highlighter` instance, removing Shiki-only options like `engine`.
- Refactored `DynamicCodeBlock` of `dynamic-codeblock.core` to take a `highlighter` and `components`.
- `fumadocs-python` highlights with Highlights by default and requires `fumadocs-core` 17.
- `@fumadocs/local-html` and `fumadocs-twoslash` no longer need `shiki`.

## fumadocs-typescript@5.6.5

### Show boolean props as `boolean`

- Simplify the type of a `boolean` prop, optional or not, to `boolean` instead of `union`.

## fumadocs-typescript@5.6.4

### Parse `@param` tags without a hyphen

The name of a `@param` tag ends at the first whitespace, so `@param value The new value` and descriptions with a `-` in them keep their name and description.

## fumadocs-typescript@5.6.3

### Inline type tables

- Each `<AutoTypeTable type="..." />` without `name` has its own id, so pages with several inline type tables no longer repeat ids.
- Inline type tables no longer get a `### $Fumadocs` heading in page Markdown.

## fumadocs-typescript@5.6.2

### Stop TypeScript processes when idle

- Twoslash, type tables and story transforms stop their TypeScript process once they have no pending work, instead of keeping it until the build ends.

## fumadocs-typescript@5.6.1

### Files for agents

- `llms()` adds `files()` and `serve(path)`: `llms.txt`, `llms-full.txt` and `<page>.md` files by their public path, served from one route.
- URL directories get their own `llms-full.txt`, listed in `llms.txt`, so large docs can be read section by section.
- `llms.txt` from `serve()` links pages to their Markdown.
- The `filter` option leaves pages out of `full()` and the files.
- Components without a Markdown form keep their MDX tag name in processed Markdown, also in production builds.
- The `get_page` MCP tool accepts URLs with a hash or query, like the URLs of search results.
- Auto type tables show the full type of each prop in Markdown.

## fumadocs-typescript@5.6.0

### Bring your own highlighter

Shiki stays the default, and isn't loaded when you highlight code with another highlighter.

- `fumadocs-core/highlight` exports a `Highlighter` interface, created with `createHighlights()` from `fumadocs-core/highlight/highlights` (`@pierre/highlights`) or `createShikiHighlighter()` from `fumadocs-core/highlight/shiki`, `override()` creates one with other options.
- `rehypeCodeFromHighlighter` from `fumadocs-core/mdx-plugins/rehype-code.core` highlights code blocks with a highlighter, or a function creating one with the transformers of Fumadocs. `createRehypeCode` is deprecated, Sätteri has `rehypeCodeFromHighlighter` in `@fumadocs/satteri/rehype-code`. Pass `transformerTwoslash()` in its `transformers` option to analyze Twoslash blocks in batches.
- `createServerCodeBlock()` and `createDynamicCodeBlock()` in Fumadocs UI create code blocks from a highlighter. Dynamic code blocks are highlighted on the server too.
- `toJsx()` from `fumadocs-core/utils/hast-to-jsx` converts hast into React elements like `toJsxRuntime()` of `hast-util-to-jsx-runtime`, MDX nodes through an `evaluator`, over 10x faster on highlighted code, whose spans render as one HTML string. Every Fumadocs renderer uses it, `hast-util-to-jsx-runtime` is no longer a dependency.
- Twoslash loads the languages of code blocks in popups before highlighting, an unknown language there no longer fails the code block.
- OpenAPI Standalone highlights code blocks with Highlights, in its server-rendered pages too.
- The page factories of OpenAPI, GraphQL and AsyncAPI, type tables, `createPython()`, `createPythonComponents()`, `localHtml()` and the shadcn `createSnippet()` take a `highlighter`.
- Deprecated `shiki` and `shikiOptions` of the API pages and `shiki` of type tables, pass a `highlighter` instead.
- Integrations require `fumadocs-core` 16.17.8, the API pages and shadcn also require `fumadocs-ui` 16.17.8.

### TypeScript 7.1

Twoslash, type tables and story controls run on the stable API of TypeScript 7.1 (`typescript@7.1.0-beta`), with code loaded as in-memory files.

- Twoslash no longer writes code blocks to the `.twoslash` directory, you can remove it from `.gitignore`.
- Twoslash completions work in the global scope, relative paths in compiler options (like `paths`) resolve from `cwd`.
- No `tsconfig.fumadocs-typescript.json` or `tsconfig.fumadocs-story.json` is generated.
- Type tables are 2.4x faster on large API references, each from a program of its file and the files it imports.
- The `transform` option of type tables gets the checker of TypeScript 7.1, `typeToString()` takes `TypeFormatFlags`.

## fumadocs-typescript@5.5.2

### Code blocks in type tables

- `remarkAutoTypeTable()` of `@fumadocs/satteri` highlights the code blocks in descriptions.
- Code blocks of unknown languages in descriptions are shown as plain text, instead of failing the build.

## fumadocs-typescript@5.5.1

### Format generated Markdown tables

- Generated tables have aligned columns: the type tables of `auto-type-table`, the tables of `renderToMarkdown()` and the table rows of search records.
- `markdownTable()` from `fumadocs-core/mdx-plugins/stringifier` creates a formatted table for your plugins.
- `fumadocs-typescript` requires `fumadocs-core` 16.17.1.

## fumadocs-typescript@5.5.0

### Index tables by row

Structured data records each table row as a Markdown table of its header row and itself, instead of a record per cell. Type tables from `auto-type-table` record a row for each prop instead of the `TypeTable` element. Re-sync your search indexes to pick them up.

- `remarkStructure()` defaults `types` to `table` instead of `tableCell`.
- `tableRowToStructuredData()` from `fumadocs-core/search` creates the structured data of a table row, `typeTableToStructuredData()` from `fumadocs-typescript` of a type table.
- Search hooks group the rows of a table into a `table` item, `<SearchDialogList />` renders it with `Table`, `<SearchDialogListTable />` by default.
- Algolia and Orama Cloud link to the anchor of every record, like the props of type tables.
- Orama Cloud searches `title`, `section` and `content` by default, set `params.properties` to search other fields.
- `remarkStructure()` of Sätteri records the `data.structuredData` of nodes in place of the nodes.

### Fix images in descriptions, show the OAuth redirect URI

- Images in Markdown of API pages, like the description of an operation, and in descriptions of `<AutoTypeTable />` props no longer crash the page with "Element type is invalid".
- The OAuth panel of the playground shows the `redirect_uri` of the authorization code and implicit flows, with a button to copy it: the `oauthRedirectUrl` route when set, otherwise the current page.
- The Authorize row of OAuth schemes in the playground is one button, filling the row.

Fix [#3661](https://github.com/fuma-nama/fumadocs/issues/3661), [#3663](https://github.com/fuma-nama/fumadocs/issues/3663)

### Markdown and search records from the authored source

`remarkLLMs()` and `remarkStructure()` of `fumadocs-core` slice their Markdown from the authored source like Sätteri, instead of stringifying the syntax tree. It is much faster, Markdown is no longer escaped or reformatted, and local images keep their addresses. Re-sync your search indexes to pick up the new records.

- Plugins record the Markdown of content they replace with `replaceSource()` or `embedSource()` from `fumadocs-core/mdx-plugins/stringifier`, in place of `data._stringify`, and add search records with `data.structuredData`. Nodes they insert otherwise are left out. A `namespace` limits an edit to the stringifiers of that namespace, like `search` for search records.
- Search records are always Markdown, also in Sätteri. `filterElement` replaces `stringify.filterElement`, it chooses the JSX elements kept as HTML tags (`File`, `TypeTable`, `Callout` and `Card` by default) that search dialogs render as components. Other elements and links are replaced by their content, images are removed, and an element on one line is recorded like a paragraph.
- Removed `defaultStringifier()` (use `createStringifier()`), `StringifyOptions`, `allowedMdxAttributes`, `filterMdxAttributes`, `placeholder()` (use `mdxAsPlaceholder`), and the `stringify` and `mdast-util-to-markdown` options of both plugins.
- Included content goes through the plugins like the document's own, Sätteri includes `.md` files as Markdown.
- `<auto-files>` shows its files in a code block, `auto-type-table` its props in a Markdown table, created by `typeTableToMarkdown()` from `fumadocs-typescript`.
- `remarkShow()` and `fileGenerator()` of `fumadocs-docgen` record their Markdown, generators receive the `file` to do the same.
- Records of `fumadocs-obsidian` resolve wikilinks, and leave comments, block IDs, callout markers and embeds out. Comments are removed before parsing, so they no longer split a paragraph.
- Pages of `fumadocs-python` compile from their MDX, so they have Markdown and search records.
- `fumadocs-mdx`, `fumadocs-docgen` and `fumadocs-obsidian` require `fumadocs-core` 16.17.0.

Fix [#3662](https://github.com/fuma-nama/fumadocs/issues/3662)

## fumadocs-typescript@5.4.1

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## fumadocs-typescript@5.4.0

### Generate type tables with the native TypeScript compiler

`fumadocs-typescript` no longer uses ts-morph. It drives the TypeScript 7 native compiler (`tsgo`) through the `typescript/unstable/sync` API, bundled as a dependency, so it works regardless of the TypeScript version of your project, including TypeScript 7 before its programmatic API is stable.

Only the documented files (and what they import) are loaded into the compiler, instead of the entire `tsconfig.json` project. On the Fumadocs docs site this makes cold generation about 5x faster (first table 500 ms → 50 ms, later tables 20 ms → 5 ms) with roughly half the memory.

**Behavior changes**

- `transform` and `typeSimplifier` hooks receive TypeScript 7 API objects (`Type`, `Symbol`, `Checker`, `Node`) instead of ts-morph wrappers. `this.program` is the TypeScript 7 `Project`, and `this.checker` is available.
- The `project` option of `createGenerator()` takes the `Project` returned by `createProject()`.
- Members of mapped types (e.g. `Pick`) and unions may be printed in a different order, following the native compiler.

## fumadocs-typescript@5.3.0

### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

## fumadocs-typescript@5.2.7

### Migrate to `cnfast`

Drop `tailwind-merge`.

# fumadocs-typescript

## 5.2.6

### Patch Changes

- 64d6b10: Bump `ts-morph`

## 5.2.5

### Patch Changes

- ccad791: update peer deps
- Updated dependencies [e1567e2]
- Updated dependencies [9a200c8]
- Updated dependencies [c731a92]
- Updated dependencies [ccad791]
- Updated dependencies [a4189ce]
  - fumadocs-core@16.7.15
  - fumadocs-ui@16.7.15

## 5.2.4

### Patch Changes

- 2d8f596: fix `npm pack` skipping nested `node_modules`
- Updated dependencies [2d8f596]
  - fumadocs-ui@16.7.14
  - fumadocs-core@16.7.14

## 5.2.3

### Patch Changes

- 690ddb9: bundle more deps
- Updated dependencies [690ddb9]
  - fumadocs-ui@16.7.13
  - fumadocs-core@16.7.13

## 5.2.2

### Patch Changes

- a070650: fix `remarkAutoTypeTable` not serializing `deprecated` field to MDX output
- Updated dependencies [5524927]
- Updated dependencies [d47c4f1]
  - fumadocs-core@16.7.11
  - fumadocs-ui@16.7.11

## 5.2.1

### Patch Changes

- c64e406: fix `noUndefined` for union types in `getSimpleForm()`
- Updated dependencies [f7e69a6]
  - fumadocs-ui@16.7.8
  - fumadocs-core@16.7.8

## 5.2.0

### Minor Changes

- 1fc5549: Bump deps

### Patch Changes

- 8ec9cbe: More options for simplifying types
- Updated dependencies [8bdee70]
- Updated dependencies [bdffeba]
- Updated dependencies [3d17757]
- Updated dependencies [f45d703]
- Updated dependencies [45aa454]
  - fumadocs-ui@16.7.0
  - fumadocs-core@16.7.0

## 5.1.5

### Patch Changes

- 5453502: use Shiki.js v4
- Updated dependencies [5453502]
  - fumadocs-ui@16.6.8
  - fumadocs-core@16.6.8

## 5.1.4

### Patch Changes

- 16360ef: fix tag parser
- Updated dependencies [1a614de]
- Updated dependencies [6ab6692]
  - fumadocs-core@16.6.5
  - fumadocs-ui@16.6.5

## 5.1.3

### Patch Changes

- 071347a: Support props passthrough for type tables
- 20cd4d6: Support ID & `@fumadocsHref` tag in type tables
- Updated dependencies [00c9a0f]
- Updated dependencies [20cd4d6]
  - fumadocs-core@16.6.1
  - fumadocs-ui@16.6.1

## 5.1.2

### Patch Changes

- c22f6ee: bump tsdown
- Updated dependencies [c22f6ee]
  - fumadocs-ui@16.5.2
  - fumadocs-core@16.5.2

## 5.1.0

### Minor Changes

- f6cecbf: Use Universal Shiki configuration for Markdown renderer

### Patch Changes

- Updated dependencies [9ba1250]
  - fumadocs-ui@16.6.0
  - fumadocs-core@16.6.0

## 5.0.1

### Patch Changes

- 689d31e: Improve error message
- b16a32f: Switch to tsdown for bundling
- Updated dependencies [590d36a]
- Updated dependencies [98d38ff]
- Updated dependencies [446631d]
- Updated dependencies [b16a32f]
  - fumadocs-core@16.4.2
  - fumadocs-ui@16.4.2

## 5.0.0

### Major Changes

- 9a3e2e8: **Require async for `generator.generateDocumentation()`**

  This is necessary to support async cache adapter.

- 9a3e2e8: **Remove deprecated APIs**
  - removed standalone `generateDocumentation()` function, create a generator instead.
  - removed `generateFiles` & MDX generation APIs, use `remarkAutoTypeTable` instead.

- 9a3e2e8: **Require explicit cache**

  Previously, we enabled file system cache by default, but the directory is not customisable and only support Next.js.

  Now, cache is disabled by default and require explicit declaration.

  Update all your `createGenerator()` calls:

  ```ts
  import {
    createGenerator,
    createFileSystemGeneratorCache,
  } from "fumadocs-typescript";

  const generator = createGenerator({
    // add this!
    cache: createFileSystemGeneratorCache(".next/fumadocs-typescript"),
  });
  ```

### Patch Changes

- Updated dependencies [7c78045]
  - fumadocs-ui@16.3.2
  - fumadocs-core@16.3.2

## 4.0.14

### Patch Changes

- f728e67: Support customising full type with `@fumadocsType` tag
- Updated dependencies [da87713]
- Updated dependencies [d17499b]
  - fumadocs-core@16.2.4
  - fumadocs-ui@16.2.4

## 4.0.13

### Patch Changes

- ca09b6a: Core: Support accessing MDX plugins separately at `fumadocs-core/mdx-plugins/*`
- Updated dependencies [bc97236]
- Updated dependencies [ca09b6a]
- Updated dependencies [c0df2c4]
- Updated dependencies [117ad86]
  - fumadocs-core@16.0.8
  - fumadocs-ui@16.0.8

## 4.0.12

### Patch Changes

- 5210f18: Support Fumadocs 16 in `peerDependencies`.
- Updated dependencies [1494340]
- Updated dependencies [230c6bf]
- Updated dependencies [851897c]
- Updated dependencies [de0ce6d]
- Updated dependencies [4049ccc]
- Updated dependencies [0ed0ca6]
- Updated dependencies [429c41a]
- Updated dependencies [5210f18]
- Updated dependencies [cbc93e9]
- Updated dependencies [42f09c3]
- Updated dependencies [55afd8a]
- Updated dependencies [5966e23]
  - fumadocs-ui@16.0.0
  - fumadocs-core@16.0.0

## 4.0.11

### Patch Changes

- a3a14e7: Bump deps
- Updated dependencies [a3a14e7]
- Updated dependencies [7b0d839]
  - fumadocs-core@15.8.3
  - fumadocs-ui@15.8.3

## 4.0.10

### Patch Changes

- e0cfcdc: Improve simple type generation
- Updated dependencies [90cf1fe]
- Updated dependencies [ad9a004]
- Updated dependencies [90cf1fe]
- Updated dependencies [6c3bde5]
- Updated dependencies [747bdbc]
  - fumadocs-ui@15.8.2
  - fumadocs-core@15.8.2

## 4.0.9

### Patch Changes

- 43cbf32: Fix `@remarks` used for full instead of simplified type form
- Updated dependencies [655bb46]
- Updated dependencies [53a0635]
- Updated dependencies [d1ae3e8]
- Updated dependencies [6548a59]
- Updated dependencies [51268ec]
- Updated dependencies [51268ec]
  - fumadocs-core@15.8.0
  - fumadocs-ui@15.8.0

## 4.0.8

### Patch Changes

- 0d55667: Enforce `peerDeps` on Fumadocs deps
- Updated dependencies [c948f59]
  - fumadocs-core@15.7.10
  - fumadocs-ui@15.7.10

## 4.0.7

### Patch Changes

- 45c7531: Type Table: Support displaying parameters & return types
- 4082acc: Redesign Type Table

## 4.0.6

### Patch Changes

- 1b7bc4b: Add `@types/react` to optional peer dependency to avoid version conflict in monorepos

## 4.0.5

### Patch Changes

- a6c909b: Removed unused devDependencies and migrated from `fast-glob` to `tinyglobby`

## 4.0.4

### Patch Changes

- 6b04eed: Fix errors on special keys
- a1f3273: Lazy load compiler instance

## 4.0.3

### Patch Changes

- 3a5595a: Support deprecated properties in Type Table

## 4.0.2

### Patch Changes

- 38117c1: add `null | undefined` to optional props in an object type

## 4.0.1

### Patch Changes

- f67d20f: Fix `remark-auto-type-table` doesn't render `required` property

## 4.0.0

### Major Changes

- b83d946: **Use `createGenerator` API**

  Create a generator instance:

  ```ts
  import { createGenerator } from "fumadocs-typescript";

  const generator = createGenerator(tsconfig);
  ```

  Refactor:

  ```tsx
  import { remarkAutoTypeTable, createTypeTable } from 'fumadocs-typescript';

  generateDocumentation('./file.ts', 'MyClass', fs.readFileSync('./file.ts').toString())
  generateMDX('content', {...})
  generateFiles({...})
  const processor = createProcessor({
      remarkPlugins: [remarkAutoTypeTable],
  });

  const AutoTypeTable = createTypeTable()
  return <AutoTypeTable {...props} />
  ```

  To:

  ```tsx
  import { AutoTypeTable, remarkAutoTypeTable } from "fumadocs-typescript";

  generator.generateDocumentation({path: './file.ts'}, 'MyClass')
  generateMDX(generator, 'content', { ... })
  generateFiles(generator, { ... })
  const processor = createProcessor({
      remarkPlugins: [
          [remarkAutoTypeTable, { generator }],
      ],
  });

  return <AutoTypeTable generator={generator} {...props} />
  ```

  This ensures the compiler instance is always re-used.

## 3.1.0

### Minor Changes

- 42d68a6: Support `remarkAutoTypeTable` plugin, deprecate MDX generator in favour of new remark plugin

### Patch Changes

- 5d0dd11: Support overriding `renderMarkdown` function

## 3.0.4

### Patch Changes

- 7608f4e: Support showing optional properties on TypeTable

## 3.0.3

### Patch Changes

- b9601fb: Update Shiki

## 3.0.2

### Patch Changes

- c042eb7: Fix private class members

## 3.0.1

### Patch Changes

- d6d290c: Upgrade Shiki

## 3.0.0

### Major Changes

- f9adba6: Return an array of doc entry in `generateDocumentation`

### Minor Changes

- f9adba6: Support inline type syntax in `AutoTypeTable` `type` prop
- f9adba6: Support `createTypeTable` for shared project instance

### Patch Changes

- be820c4: Bump deps

## 2.1.0

### Minor Changes

- 3a2c837: Disable cache on program-level

### Patch Changes

- 0c251e5: Bump deps

## 2.0.1

### Patch Changes

- 8ef2b68: Bump deps

## 2.0.0

### Major Changes

- f75287d: **Introduce `fumadocs-docgen` package.**

  Offer a better authoring experience for advanced use cases.
  - Move `remark-dynamic-content` and `remark-install` plugins to the new package `fumadocs-docgen`.
  - Support Typescript generator by default

  **Usage**

  Add the `remarkDocGen` plugin to your remark plugins.

  ```ts
  import { remarkDocGen, fileGenerator } from "fumadocs-docgen";

  remark().use(remarkDocGen, { generators: [fileGenerator()] });
  ```

  Generate docs with code blocks.

  ````mdx
  ```json doc-gen:<generator>
  {
    // options
  }
  ```
  ````

  **Migrate**

  For `remarkDynamicContent`, enable `fileGenerator` and use this syntax:

  ````mdx
  ```json doc-gen:file
  {
    "file": "./path/to/my-file.txt"
  }
  ```
  ````

  For `remarkInstall`, it remains the same:

  ```ts
  import { remarkInstall } from "fumadocs-docgen";
  ```

## 1.0.2

### Patch Changes

- 77b5b70: Fix compatibility problems with Typescript 5.4.3

## 1.0.1

### Patch Changes

- f4aa6b6: Ignore fields marked with `@internal` tag

## 1.0.0

### Major Changes

- 321d1e1f: Support markdown in type description

### Minor Changes

- 722c2d6e: Support generating MDX files

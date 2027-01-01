## fumadocs-obsidian@1.2.10

### Keep notes with empty properties

- Notes with empty properties are no longer skipped, including the properties of your own `frontmatterSchema`.

## fumadocs-obsidian@1.2.9

### Links to attachments

- Keep the requested page when following Markdown links and wikilinks to a PDF.

## fumadocs-obsidian@1.2.8

### Keep the text around note embeds

- A paragraph with note embeds like `![[note]]` keeps its text in order, without repeating formatted text and links.

### Resolve links relative to their note

- Links like `[Note](folder/note.md)` and `[[folder/note]]` resolve from the folder of their note when the vault has no such path, the format of Obsidian's "Relative path to file" setting.

## fumadocs-obsidian@1.2.7

### Fumadocs 17 support

- Support Fumadocs 17 in `peerDependencies`.

## fumadocs-obsidian@1.2.6

### Preserve hashes in linked Obsidian headings

- Markdown links resolve to the complete heading when its text contains `#`, such as `C# API`.

### Resolve relative links to files with reserved characters in their names

- Relative Markdown links with percent-encoded `#`, `?` and other reserved characters, like `./C%23.md`, resolve to their pages.
- Obsidian links to notes with `%` or `?` in their file names resolve to their pages.

## fumadocs-obsidian@1.2.5

### Resolve percent-encoded heading links

- Markdown links to headings with encoded characters, like `#R%26D`, point to the heading.

### Preserve custom Obsidian callouts

- Render callouts with hyphenated type names as callouts.

### Resolve Obsidian wikilinks in headings

- Wikilinks in headings render as links, and heading IDs use their displayed text.

### Resolve Obsidian wikilinks in tables

- Wikilinks in table cells render as links, including aliases written as `[[note\|alias]]`.

### Resolve links regardless of case

- Like Obsidian, `[[my note]]` links to `My Note.md`.

### Smaller installs

- `fumadocs-preview` no longer bundles three copies of Shiki's languages and themes, about 30 MB less.
- `fumadocs-preview` no longer depends on `dotenv`.
- `@fumadocs/language` and the content source packages no longer ship source maps.
- `create-fumadocs-app` is 28 KB smaller.

### Faster preview

- `fumadocs-preview` highlights code blocks 5 to 8 times faster with `@pierre/highlights`.

## fumadocs-obsidian@1.2.4

### Support block IDs with hyphens

- `^my-block` at the end of a paragraph becomes the section ID, like `^abc123`.

### Keep every line of a callout body

- A callout body that continues the title paragraph keeps its third and later lines.

### Read the callout type and fold marker like Obsidian

- `> [!WARNING]- Title` renders a warning callout titled "Title".

### Render a callout without a title

- `> [!note]` followed by body lines keeps them in the body, without an empty title.

## fumadocs-obsidian@1.2.1

### Components per page in press plugins

- The press plugins of Fumadocs MDX, Obsidian, Notion and Sanity accept `components` as a function of the page, typed by the pages of the site.

## fumadocs-obsidian@1.2.0

### Framework plugins

- Added `fumadocs-core/framework/plugin`: the plugin API for integrations to add routes and page content to frameworks.
- Integrations export their plugin as the default export of `/press`: `openapiPlugin()`, `asyncapiPlugin()`, `graphqlPlugin()`, `notionPlugin()`, `obsidianPlugin()` and `sanityPlugin()`.
- The pages of `staticSource()` and `dynamicSource()` of OpenAPI, AsyncAPI and GraphQL have `full: true` in their page data, like generated files.

## fumadocs-obsidian@1.1.0

### Watch the dependencies of local content

- Integrations call `file.addDependency(path)` for the files a parsed file depends on, like included files. A change to them invalidates the file, and the Vite & dev server watchers watch them, even outside the content directory.
- `invalidateFile()` returns whether the source uses the file, `onDependency()` listens to the dependencies. Custom sources passed to the watchers need both.
- `watchWithVite()` called after the Vite server started now watches content directories outside of Vite's root.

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

## fumadocs-obsidian@1.0.6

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

## fumadocs-obsidian@1.0.5

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## fumadocs-obsidian@1.0.4

### Replace `cnfast` with `cn`

Internal refactor only.

## fumadocs-obsidian@1.0.3

### Read structured data from `page.data.structuredData()`

Search indexing no longer falls back to `(await page.data.load()).structuredData`. Runtime content sources expose `structuredData()` on page data instead, sharing the compile with `load()`:

```ts
const structuredData = await page.data.structuredData();
```

The renderer returned by `load()` still carries `structuredData`, existing code keeps working.

## fumadocs-obsidian@1.0.1

### Support CSS preset

Include required css classes by importing the preset.

## fumadocs-obsidian@1.0.0

### Obsidian content source v1

Render Obsidian vaults directly through static or dynamic Fumadocs sources, with lazy in-memory compilation and local content hot reload. Remove the old generated-file and remark-plugin integrations.

Resolve URL-encoded relative file links against their decoded source paths.

## fumadocs-obsidian@0.2.1

### Migrate from `js-yaml` to `yaml`

## fumadocs-obsidian@0.2.0

### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

# fumadocs-obsidian

## 0.1.0

### Minor Changes

- a744f9f: Update min Fumadocs version

### Patch Changes

- a744f9f: Support frontmatter parsing at core-level

## 0.0.15

### Patch Changes

- 2d8f596: fix `npm pack` skipping nested `node_modules`
- Updated dependencies [2d8f596]
  - fumadocs-core@16.7.14

## 0.0.14

### Patch Changes

- 690ddb9: bundle more deps
- Updated dependencies [690ddb9]
  - fumadocs-core@16.7.13

## 0.0.13

### Patch Changes

- 5453502: use Shiki.js v4
- Updated dependencies [5453502]
  - fumadocs-core@16.6.8

## 0.0.12

### Patch Changes

- 1a614de: enforce MDX stringifier by default
- Updated dependencies [1a614de]
- Updated dependencies [6ab6692]
  - fumadocs-core@16.6.5

## 0.0.11

### Patch Changes

- c22f6ee: bump tsdown
- Updated dependencies [c22f6ee]
  - fumadocs-core@16.5.2

## 0.0.10

### Patch Changes

- 3b216f5: Allow data files in obsidian vaults
- Updated dependencies [48dd0c2]
  - fumadocs-core@16.4.9

## 0.0.9

### Patch Changes

- d7c2752: support custom frontmatter function & preserve by default
  - fumadocs-core@16.4.5

## 0.0.8

### Patch Changes

- b9a3d31: Support Math syntax & custom remark plugins

## 0.0.7

### Patch Changes

- b16a32f: Switch to tsdown for bundling
- dd7498f: fix slugification
- Updated dependencies [590d36a]
- Updated dependencies [98d38ff]
- Updated dependencies [446631d]
- Updated dependencies [b16a32f]
  - fumadocs-core@16.4.2

## 0.0.6

### Patch Changes

- ca09b6a: Core: Support accessing MDX plugins separately at `fumadocs-core/mdx-plugins/*`
- Updated dependencies [bc97236]
- Updated dependencies [ca09b6a]
- Updated dependencies [c0df2c4]
- Updated dependencies [117ad86]
  - fumadocs-core@16.0.8
  - fumadocs-ui@16.0.8

## 0.0.5

### Patch Changes

- 845075f: Enable `remark-gfm` by default
- Updated dependencies [d511232]
  - fumadocs-core@16.0.2
  - fumadocs-ui@16.0.2

## 0.0.4

### Patch Changes

- dd88c48: Resolve & transform image urls (such as `![alt](./path.png)`).
- 6c30093: Improve internal transformations to unwrap paragraphs
- 254b934: Experimental support for usage without scripts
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

## 0.0.3

### Patch Changes

- a3a14e7: Bump deps
- Updated dependencies [a3a14e7]
- Updated dependencies [7b0d839]
  - fumadocs-core@15.8.3
  - fumadocs-ui@15.8.3

## 0.0.2

### Patch Changes

- 533fced: Support built-in `readVaultFiles` & `writeVaultFiles` & `fromVault`.
- f7353e0: Fix bugs

## 0.0.1

### Patch Changes

- d2b5ebe: Initial release
- Updated dependencies [dc6d8a0]
  - fumadocs-ui@15.7.6
  - fumadocs-core@15.7.6

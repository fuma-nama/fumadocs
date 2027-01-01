## @fumadocs/satteri@0.11.0

### Include sections by headings in components

- `<include>./page.mdx#heading</include>` of a heading in a component like `<Step>` no longer includes the steps after it.
- Sätteri finds headings inside components.

### Sätteri 0.12

- `satteri` ^0.12.0 is required.
- Text like `10:30`, `16:9` or `localhost:3000` no longer loses the part after the colon, including in heading IDs and image descriptions.
- Text directives like `:kbd[K]` are disabled by default. Set `features: { directive: true }` to use them in your plugins.
- `::leaf` and `:::container` directives work as before.

### Keep earlier Markdown edits of a node

- `s.stringify(node)` in `replaceSource()` now applies the edits other plugins made to the node before it.
- Including a file with `<include lang="npm">` or `lang="mermaid"` now gives its code block in processed Markdown.
- Including a `<section id>` written on one line keeps its content in a paragraph.

### Local images with queries and fragments

- Fix image sizing for URLs like `/logo.png?v=2` when `useImport` is disabled.
- Keep queries and fragments in image URLs served from a CDN.
- Ignore SVG files that can't be measured when their URL has a query or fragment too.

### Embed included content like the unified compiler

- A multi-line `<include>` in a list item or blockquote of an included file no longer splits the list or fails the build.
- Including an indented section keeps the nesting of its lists.
- An included code file no longer ends with an empty line.
- Included files are parsed on their own: link definitions aren't shared between them, and an `<include>` in the middle of a paragraph replaces the paragraph.

### Sätteri type tables

- Keep parameter names and descriptions separate when `@param` has no hyphen.
- Export `parseTags()` from `fumadocs-typescript`, `@fumadocs/satteri` needs its version 6.0.3 or later.

### Type table search results

- Link search results to the right prop when `<auto-type-table>` has a custom ID.

## @fumadocs/satteri@0.10.2

### Include a section by its heading

- Add a `heading` attribute to `<include>`: `<include heading="1. Install">./a.mdx</include>` includes the section under `### 1. Install`.

## @fumadocs/satteri@0.10.1

### Fix images with `%` in their URLs

- Keep the percent-encoding of external image URLs, like `https://img.shields.io/badge/coverage-100%25-green`.
- Support local images with a bare `%` in their paths, like `./100%.png`.
- Apply `onError` to invalid image URLs.
- Leave data URL images untouched in the Sätteri `remarkImage` plugin.

## @fumadocs/satteri@0.10.0

### Removed deprecated and legacy APIs

- Removed `remarkAdmonition`: use `remarkDirectiveAdmonition` with `remark-directive`.
- Removed `remarkFeedbackBlock`: use `remarkBlockId({ addDataAttribute: 'feedback' })`.
- Removed `HighlightCompileOptions`.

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

## @fumadocs/satteri@0.9.2

### Search records and processed Markdown

- A plugin that rewrites a link URL or an element attribute no longer leaves broken text like `](url` in search records and processed Markdown.
- `<br />` keeps text apart in search records, like code spans in table cells.
- `@fumadocs/satteri/stringifier` exports `replaceSource()`, `embedSource()` and `replaceNode()`, to edit the Markdown of Sätteri plugins.

## @fumadocs/satteri@0.9.1

### Smaller highlighted code in MDX

- MDX pages compile the tokens of code blocks into HTML, so pages are smaller and build faster: about 45% less build time on a 300-page site.
- The `span` of MDX components no longer applies to tokens, and `code` gets the HTML of a code block instead of children. Set `rehypeCodeOptions: { tokens: 'jsx' }` to keep them.
- `rehypeCode()` of `fumadocs-core` accepts the `tokens` option, and Sätteri uses it instead of its own.
- Deprecated `HighlightCompileOptions` of `@fumadocs/satteri/rehype-code`, use `RehypeCodeFromHighlighterOptions`.

## @fumadocs/satteri@0.9.0

### Icons and other values in frontmatter code

- `fumadocs-mdx`: frontmatter in code and meta files in code are part of the compiled page, so they can hold any value, like `icon: <RocketIcon />`.
- `fumadocs-mdx`: meta files in code can be `meta.tsx` or `meta.jsx`.
- `fumadocs-core`: refactored `icon` of `pageSchema`, `metaSchema`, `PageData` and `MetaData` to accept a React element as well as an icon name.
- `@fumadocs/satteri`: `collectExports()` of plugins can replace the `frontmatter` export.
- `@fumadocs/astro`: frontmatter in code imports the components that it uses as JSX tags.
- Templates set page icons in frontmatter code, without `lucideIconsPlugin()`.

### Removed dynamic mode

- `fumadocs-mdx`: removed the `dynamic` option of collections, the `.source/dynamic.ts` entry and `fumadocs-mdx/runtime/dynamic`. Use [local-md](https://fumadocs.dev/docs/integrations/content/local-md) for content compiled at runtime.
- `fumadocs-mdx`: removed `fumadocs-mdx/node/loader`.
- `fumadocs-mdx`: removed the deprecated `frontmatterSchema` and `metaSchema` of `fumadocs-mdx/config`: import `pageSchema` and `metaSchema` from `fumadocs-core/source/schema`.
- `fumadocs-mdx`: removed the deprecated `components` option of `getText('processed')`: pass components as page props with the `props` option of `getPage()`.
- `fumadocs-mdx`: `mdxOptions` and `satteriOptions` functions no longer receive the build environment.

### Optional `katex` and `fumadocs-typescript`

- Refactored `katex` and `fumadocs-typescript` into optional peer dependencies. Install `katex` for math and `fumadocs-typescript` for `remarkAutoTypeTable`, as their guides do.

### Heading hooks

- Plugins can read their own syntax in headings with `headingHooks`, independent of the order of plugins.
- Heading IDs and search records leave out the syntax of TOC markers and steps: `## Changelog [!toc]` gets `#changelog`, `### 1. Install` gets `#install`.

## @fumadocs/satteri@0.8.6

### Include the sub-headings of a section

`<include>file.mdx#heading</include>` now includes the content up to the next heading of the same or a higher level, so a `## Installation` section keeps its `### npm` and `### yarn` subsections. Before, it stopped at the first heading of any level.

### Read a step title that starts with inline content

- `` ## 2. `npm install` `` and `## 3. **Configure** it` are steps, like `## 1. Install`.

### Replace the deprecated yuku packages

- Parse code with `@fumari/oxc-wasm`, one WebAssembly module for every platform.
- `remarkTs2js()` and `remarkTypeScriptToJavaScript()` keep the code as written in the JavaScript tab, with its comments and blank lines, and drop imports that only types use.
- A `ts2js` code block with an enum, a namespace with values or a parameter property fails with an error, while blocks that only `disableTrigger` converts stay TypeScript.

## @fumadocs/satteri@0.8.5

### Steps and code tabs inside `<show>`

- Steps and code tabs inside a `<show>` branch join the list around it when Remark Steps or Remark Code Tab runs before Remark Show.

## @fumadocs/satteri@0.8.4

### Clearer error for unknown code languages

- Rehype Code names the unknown language of a code block and suggests `fallbackLanguage`.
- Sätteri accepts `rehypeCodeOptions` without `themes`, the defaults fill in the rest.

## @fumadocs/satteri@0.8.3

### Fix authored code in outputs rendered at runtime

- MDX comments containing `<`, like `{/* <author@example.com> */}`, no longer fail to compile.
- A heading with a component in an expression, like `## Use {<Badge>new</Badge>}`, no longer throws when rendering.
- Member tags in expressions, like `{<Tabs.Tab />}`, render in Markdown and search like other components.
- Sätteri: a component with an object attribute in a heading, like `<Badge style={{ color: 'red' }}>`, compiles, and an object expression in a heading shows in the TOC title.

## @fumadocs/satteri@0.8.2

### Compile highlighted lines as HTML

- `rehypeCode()` and `rehypeCodeFromHighlighter()` accept `tokens: 'html'`, which compiles the tokens of a highlighted line to HTML instead of an element per token: compiled MDX is about half the size.

## @fumadocs/satteri@0.8.1

### Unique heading IDs next to custom IDs

- Headings after a custom `[#id]` no longer reuse it as their ID.

## @fumadocs/satteri@0.8.0

### Path params at runtime

- Refactored path params: each file of a dynamic path compiles once, and its content reads the params as `props` when rendering.
- Refactored `remarkShow`: conditions are checked when rendering, and the `define` option and `showElement` export are removed.
- The table of contents, structured data and processed Markdown of a page only include the `<show>` branches that show for its props, and give the values of its expressions.
- Headings with expressions get their IDs from the rendered text, and duplicate IDs only count the headings that show.
- Added the `props` option of `getPage()`: the content and outputs of the page follow these props, with its path params.
- Processed Markdown and search records resolve JSX elements like the page, with the components that it imports or declares and the MDX components of its props.
- Search records of Fumadocs MDX keep the elements of every component by default, set `filterElement` of `remarkStructure` to choose them.
- Deprecated the `components` option of `getText()`, pass MDX components as page props.
- Added `unstable_runtimeOutputs` in file data for custom content sources: the plugins export the outputs of a page as functions of its props. Without it, a document with `<show>` fails to compile.
- Added `rehypeHeading`, which gives headings their IDs from code. Fumadocs MDX, `@fumadocs/astro` and local Markdown enable it.
- Added `slugImportSource` of `remarkHeading`: a module that slugs heading IDs from the rendered text, for a custom `slug`.
- The client loader of Fumadocs MDX takes the params of a page: `preload(path, params)`, `getComponent(path, params)` and `useContent(path, props, params)`.
- Table of contents titles resolve MDX components from the page props.
- Loading a page of an async collection or of `@fumadocs/astro` no longer renders its structured data: `structuredData` of the loaded page is read without rendering, `structuredData()` renders it.
- Added the `search` target of `renderToMarkdown()`, which renders search records: `asMarkdown()` returns the target, so a component can give agents more than search indexes.
- Added the `markdown` namespace of `replaceSource()`, for edits of processed Markdown only.
- Search records no longer include the imports of included files.
- The frontmatter in code of Fumadocs MDX can use imports declared after it, and keeps the other variables declared in its statement.
- `@fumadocs/astro` supports frontmatter in code and meta files in code, like `meta.ts`.
- Async pages of Fumadocs MDX load their content once, and render without suspending again once loaded.

### Steps and tab groups across `<show>`

- Steps inside `<show>` are numbered with the steps around them, in the content and the table of contents.
- A code block inside `<show>` is a tab of the tab group around it.
- Fixed a heading like `## 1. Title` not becoming a step after a list of `###` steps.
- Sätteri `remarkSteps` supports steps inside a step, and is faster on pages without steps.

## @fumadocs/satteri@0.7.2

### Frontmatter and Meta Files in Code

- An MDX page can export `frontmatter`, merged into its frontmatter and validated by the schema. On a dynamic page, it reads the params as `props`.
- Meta files can be modules, like `meta.ts`. The meta file of a dynamic folder can export a function of the folder's params.

### Processed Markdown

- Removed content, like imports, no longer leaves blank lines.

### Path params and `<show>`

- A folder or file named `[name]` makes a page for each value listed in `staticParams` of its meta file or frontmatter.
- Each page is compiled for its params, read as `props`, and a file at a static path replaces the page of its value.
- `<show when={...}>` shows content on a condition. Conditions on params and inlined env vars are decided before headings, TOC, search and Markdown.
- The `define` option of Remark Show sets the values resolved at build time, like Vite's `define`, also per page.
- Custom sources give a dynamic file `dataAt()`, and `getStaticParams()` lists its params from any storage.

### Remark Show

- The content of a kept `<show>` branch joins the content around it, like tab code blocks joining the tab group before the branch.

## @fumadocs/satteri@0.7.1

### TOC options in preset

- Add `rehypeTocOptions` to the preset options.

## @fumadocs/satteri@0.7.0

### Processed Markdown links page-relative images at their served URLs

- Images imported by Remark Image get the URLs bundlers serve them at in Remark LLMs, instead of their relative paths
- Stringifiers output JS expressions with `s.expression()`, for Markdown only known at runtime
- Search records of included content with images are no longer cut
- The Sätteri preset only imports images in bundlers, at runtime it resolves their sizes like the MDX preset

### `<include>` in Local Markdown

[`<include>`](https://fumadocs.dev/docs/mdx/include) is enabled by default in `@fumadocs/local-md` and `@fumadocs/satteri/local-md`, and pages reload when the files they include change, with both the Vite and dev server watchers.

- `invalidateFile()` returns whether the source uses the file.
- Both require `fumadocs-core` 16.17.8.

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

## @fumadocs/satteri@0.6.2

### Imports across Windows drives

- `remarkImage` and generated `.source` files import files on another drive or a UNC path by their absolute path.
- Generated imports of files in dot-folders are prefixed with `./`.

Fix [#3723](https://github.com/fuma-nama/fumadocs/issues/3723)

## @fumadocs/satteri@0.6.1

### Code blocks in type tables

- `remarkAutoTypeTable()` of `@fumadocs/satteri` highlights the code blocks in descriptions.
- Code blocks of unknown languages in descriptions are shown as plain text, instead of failing the build.

## @fumadocs/satteri@0.6.0

### Index tables by row

Structured data records each table row as a Markdown table of its header row and itself, instead of a record per cell. Type tables from `auto-type-table` record a row for each prop instead of the `TypeTable` element. Re-sync your search indexes to pick them up.

- `remarkStructure()` defaults `types` to `table` instead of `tableCell`.
- `tableRowToStructuredData()` from `fumadocs-core/search` creates the structured data of a table row, `typeTableToStructuredData()` from `fumadocs-typescript` of a type table.
- Search hooks group the rows of a table into a `table` item, `<SearchDialogList />` renders it with `Table`, `<SearchDialogListTable />` by default.
- Algolia and Orama Cloud link to the anchor of every record, like the props of type tables.
- Orama Cloud searches `title`, `section` and `content` by default, set `params.properties` to search other fields.
- `remarkStructure()` of Sätteri records the `data.structuredData` of nodes in place of the nodes.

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

### Fix Markdown output and search records

- `remarkImage()` with `onError: 'hide'` removes the right images when a paragraph has several, and Sätteri removes them from the Markdown too.
- `files` code blocks of `remarkMdxFiles()` nest the entries under the last item of a folder (after `└──`), and trees indented with spaces only.
- The remark and rehype plugins no longer slow down quadratically on large documents, like `rehypeToc()` taking 17 ms instead of 239 ms on a 5 MB page.
- `fumadocs-epub` removes every unresolved image, the second of two adjacent ones was kept.
- Sätteri: headings with expression props, like `<Badge value={1} />` or local images, compile again, without these elements in their `toc` entry.
- Sätteri: `remarkStructure()` records every node type listed in `types`, like `fumadocs-core`. A blockquote is one search record instead of two. In the Markdown, includes and type tables stay inside their list item or blockquote, heading IDs no longer break setext and closed ATX headings, and nested replacements no longer duplicate the source after them.

## @fumadocs/satteri@0.5.1

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## @fumadocs/satteri@0.5.0

### Remark LLMs: export a component with `output: "function"`

With `output: "function"`, `_markdown` becomes a component instead of a string: Markdown content is still stringified at compile time, while JSX elements stay as JSX, receiving their original props.

```ts
// fumadocs-mdx collection config
postprocess: {
  includeProcessedMarkdown: { output: 'function' },
},
```

Render it with `renderToMarkdown` from `fumadocs-core/server`. Elements resolve from `props.components`: a component can call `asMarkdown()` to output its own Markdown form, other components (including missing ones) are serialized as JSX syntax.

```tsx
import { renderToMarkdown } from 'fumadocs-core/server';

const { _markdown: Content } = await page.data.load();
const text = await renderToMarkdown(<Content components={getMDXComponents()} />);
```

`getText('processed')` keeps working: it renders the component for you, with an optional components map:

```ts
const text = await page.data.getText('processed', { components: getMDXComponents() });
```

Supported in bundler collections with both compilers, and in `dynamic: true` collections & `@fumadocs/satteri/local-md` with the Sätteri compiler.

### Slice Markdown output from the authored source

`remarkLlms` and the `stringify` mode of `remarkStructure` no longer re-stringify the document with `mdast-util-to-markdown`, they share a stringifier that slices the original source instead. On a 40 kB document with the default preset, `remarkLlms` went from 45 ms to 11 ms per compile, and structured data with `stringify` from 34 ms to 8 ms.

For `remarkLlms`, the output now matches the authored document: heading IDs are appended, frontmatter and ESM nodes are dropped, `remarkInclude` splices in the included content, and package-manager tabs, images and admonitions appear as written instead of their expanded `<Tabs>` / `<img>` / `<Callout>` forms. Heading levels also no longer lose their `#` markers. Where generated content replaces the authored form, the output shows the generated content: `remarkAutoTypeTable` renders its type tables as Markdown tables, instead of the meaningless `<auto-type-table>` tag.

For `remarkStructure`, content records keep the authored inline syntax, while links and JSX elements are flattened into their plain text. `stringify` now takes `true` or a `filterElement` callback for the elements whose syntax should be kept:

```ts
remarkStructureOptions: {
  stringify: {
    filterElement: (node) => node.name === 'TypeTable',
  },
},
```

Elements inserted by plugins (e.g. `remarkAutoTypeTable`) have no source to slice, kept ones are reconstructed from their attributes so they stay searchable.

The `mdast-util-to-markdown` based options of both plugins (`filterElement` variants returning `children-only`, `stringify` functions, `handlers`) are removed, along with the `mdast-util-gfm` and `mdast-util-mdx` dependencies. Use the plugins of `fumadocs-core` if you need custom stringification.

## @fumadocs/satteri@0.4.3

### Fix tab names that consist of a single JSX element

With `parseMdx` enabled, `remarkCodeTab` unwrapped a tab name that was entirely one JSX element and kept only its children, so icon-only names like `tab="<Home />"` rendered an empty trigger. Only paragraphs are unwrapped now, matching the behavior of `fumadocs-core`.

## @fumadocs/satteri@0.4.2

### Read structured data from `page.data.structuredData()`

Search indexing no longer falls back to `(await page.data.load()).structuredData`. Runtime content sources expose `structuredData()` on page data instead, sharing the compile with `load()`:

```ts
const structuredData = await page.data.structuredData();
```

The renderer returned by `load()` still carries `structuredData`, existing code keeps working.

## @fumadocs/satteri@0.4.0

### Sätteri 0.10

`@fumadocs/satteri` now requires `satteri` ^0.10.3, and the plugins were rewritten on its new capabilities:

- Exports (`frontmatter`, `toc`, `structuredData`, …) are emitted by an `after` document hook instead of an anchor marker appended to the source, so plugins no longer see (or need to skip) the anchor node.
- `remark-steps`, `remark-admonition` and `remark-code-tab` still detect their targets through node visitors (so documents without the construct cost nothing), but process each parent exactly once in an `after` hook, replacing the per-visit dedup workarounds.
- `remark-llms` stringifies the document root from a `before` hook instead of subscribing to 19 node types to find it.
- Markdown documents compile through Sätteri's own `markdownToJs`; the hand-assembled pipeline is gone. Raw HTML in `.md` files is still dropped, matching the previous behavior.
- `rehype-katex` parses KaTeX output with Sätteri's `htmlToHast`, dropping the `hast-util-from-html` dependency.
- No plugin reads `node.position`, so Sätteri now skips source-position tracking entirely (~15% faster parse).

**Breaking:** `ExtraPluginHooks.beforeToJs` was removed. Seed `ctx.data` from a Sätteri `before` hook on the plugin definition instead — it also receives the document root:

```ts
import { defineMdastPlugin } from 'satteri';

defineMdastPlugin({
  name: 'my-plugin',
  before(root, ctx) {
    ctx.data.myValue ??= [];
  },
});
```

## @fumadocs/satteri@0.3.2

### Introduce `@fumari/image-size`, replacing `image-size` in `remarkImage`

A fork of [probe-image-size](https://github.com/nodeca/probe-image-size) with no dependencies of its own.

```ts
import { probe, imageSize } from '@fumari/image-size';

await probe('./public/banner.png'); // { width: 1200, height: 630, type: 'png', mime: 'image/png' }
await probe('https://example.com/banner.png', { timeout: 5000 });

imageSize(bytes); // the same result, or `null`
```

`remarkImage` now uses it in both `fumadocs-core` and `@fumadocs/satteri`. Remote images are no longer downloaded in full just to be measured, and redirects are followed. Sizes are always in pixels, so an SVG sized in `em` or `pt` is converted instead of being skipped. Remote requests also time out after 30 seconds by default.

One behaviour difference worth knowing: the supported formats are avif/heic/heif, bmp, gif, ico, jpeg, png, psd, svg, tiff and webp. Sizes for jxl, tga, pnm, dds, icns, cur, ktx and jp2 can no longer be resolved and go through `onError` instead.

Sequential scanning stops after 512 KB, but that never loses an image: the one format that stores its dimensions past that point — TIFF with a trailing IFD — is resolved by following the header's pointer with a targeted read, using an HTTP `Range` request for remote files (and skipping through the body when the server ignores ranges).

## @fumadocs/satteri@0.3.0

### Support local file-system content source via Satteri

Use Satteri to load local MD/MDX files as content sources.

### Extract shared local content source logic to `@fumadocs/local-content`



### Fix math rendering

Use `katex` to render math by default.

## @fumadocs/satteri@0.2.0

### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

## fumadocs-mdx@16.2.0

### Include reference-style links in graph views

- Reference-style Markdown links now appear in graph views alongside inline links.

### Sätteri 0.12

- `satteri` ^0.12.0 is required.
- Text like `10:30`, `16:9` or `localhost:3000` no longer loses the part after the colon, including in heading IDs and image descriptions.
- Text directives like `:kbd[K]` are disabled by default. Set `features: { directive: true }` to use them in your plugins.
- `::leaf` and `:::container` directives work as before.

## fumadocs-mdx@16.1.7

### Fix Base UI hydration in Vite development

- Keep navigation controls consistent when an app also imports Base UI.

## fumadocs-mdx@16.1.6

### Vite dev server on Cloudflare Workers

- With `@cloudflare/vite-plugin`, the first page request on a fresh dev server renders instead of failing with an invalid hook call.

## fumadocs-mdx@16.1.5

### Fix folders in `macro.include`

- Patterns with a folder, like `lib/**/*.ts` and `../../packages/**/*.ts`, now match in every bundler.

## fumadocs-mdx@16.1.4

### Fumadocs 17 support

- Support Fumadocs 17 in `peerDependencies`.

## fumadocs-mdx@16.1.3

### Compile virtual MDX modules again

- An `.mdx` module that a Vite plugin serves as a virtual module, with an id that starts with `\0`, compiles instead of throwing in `statSync()`.

## fumadocs-mdx@16.1.2

### Next.js builds on Bun

- The Next.js loader runs on Bun, so `bun --bun run build` no longer fails with `module.registerHooks is not a function`.

## fumadocs-mdx@16.1.1

### Frontmatter of `client()` pages

- Pages of `client()` no longer run frontmatter in code or carry the frontmatter of their file.

### Smaller highlighted code in MDX

- MDX pages compile the tokens of code blocks into HTML, so pages are smaller and build faster: about 45% less build time on a 300-page site.
- The `span` of MDX components no longer applies to tokens, and `code` gets the HTML of a code block instead of children. Set `rehypeCodeOptions: { tokens: 'jsx' }` to keep them.
- `rehypeCode()` of `fumadocs-core` accepts the `tokens` option, and Sätteri uses it instead of its own.
- Deprecated `HighlightCompileOptions` of `@fumadocs/satteri/rehype-code`, use `RehypeCodeFromHighlighterOptions`.

### Faster Next.js rebuilds with Turbopack

- A rebuild without content changes compiles no content, about 10 seconds from 36 on a 300-page site.
- Content compiles again after you upgrade a package that `source.config.ts` or a collection imports, like Fumadocs MDX or a Markdown plugin, or one of the packages it depends on.
- Content compiles again after you edit a file that `source.config.ts` or a collection imports, without a restart of `next dev`.
- A config that fails to load is reported in seconds on a large site, it took minutes.
- A config with a missing import loads once the file or package exists, without a restart of `next dev`.

### Pages compile once on Turbopack

- Production builds on Turbopack compile a page once for its page and its route handlers, like search and `llms.txt`: about 10% less build time on a 300-page site.

### Reload the config when its imports change on Vite

- The dev server reloads `source.config.ts` after you edit a file that it imports.
- A config that fails to reload is reported, and the dev server keeps running.

## fumadocs-mdx@16.1.0

### Accept TypeScript assertions on static macro options

- Literal macro options can use `as` and `satisfies` without failing during bundling.

### `client()` of Macro API collections

- Client code renders pages from `docs.client()`, which only loads their compiled content.
- Refactored collections in client code to import the content of pages only: read frontmatter and meta files on the server.
- Deprecated `preload()` and `body` on the entries of a collection, in favour of `client()`.
- Fixed the `node:fs/promises` warning of Vite when client code imports a collection.
- React Router and TanStack Start templates use `docs.client()`.

## fumadocs-mdx@16.0.1

### Collections outside the Vite root

- Fix pages in a collection outside the Vite root failing to import React and Fumadocs.

### JSON imports in macro collections

- Fix builds failing when the options of a macro collection import a JSON file.

### Optional page titles

- `title` is optional in `pageSchema`, a page without one is named after its file instead of its first `#` heading.

## fumadocs-mdx@16.0.0

### Faster builds and page loads

- `fumadocs-mdx` compiles a content file once for all environments of a Vite build, like the client and the server of React Router.
- `serializePageTree()` serializes each page tree once, instead of on every page load.
- The built-in search index uses less than a third of its previous memory on the server, and its static export is about 30% smaller.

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

### Async collections and processed Markdown by default

- `fumadocs-mdx`: doc collections are async by default. Their content loads when a page renders: read `body` and `toc` from `await page.data.load()`. Set `async: false` to load every page upfront.
- `fumadocs-mdx`: `page.data.lastModified` is available before the content loads, and `load()` no longer returns it.
- `fumadocs-mdx`: `includeProcessedMarkdown` is on by default, so `getText('processed')` works without config.
- `fumadocs-mdx`: removed `includeMDAST` and `getMDAST()`.
- `@fumadocs/astro`: refactored `includeProcessedMarkdown` to default to `true`.
- `fumadocs-core`: deprecated `mdxAsPlaceholder` of `remarkLLMs` and `renderPlaceholder()`: use `output: 'function'` with `asMarkdown()`.
- `@fumadocs/cli`: generated code matches the `async` option of your collection.
- `@fumadocs/cli`: no longer edits collection configs to enable processed Markdown. AI chat, `llms.txt`, MCP, WebMCP and EPUB refuse to install on a collection with `includeProcessedMarkdown: false`.
- Templates read page content with `load()`.

### Code runs on your bundler, without esbuild

- Removed the `esbuild` dependency, about 10 MB of install size.
- `source.config.ts` and macro modules run on your app's toolchain (Vite's module runner, Next.js's SWC, Bun, or Rolldown) with TypeScript, JSX and your tsconfig paths.
- Requires Node.js 22.15+ or 23.5+.
- The Node.js loader needs `rolldown` installed.
- On Bun, meta files in code load in macro collections.
- Removed the `getCompiledConfigPath()` method of `this.core` in plugins.

### Collections in the Macro API with runtime validation

- `fumadocs-mdx`: collections are defined only with the Macro API (`fumadocs-mdx/macro`). `source.config.ts` is optional and holds only global options.
- `fumadocs-mdx`: removed `defineDocs`, `defineCollections` and their types from `fumadocs-mdx/config`.
- `fumadocs-mdx`: removed workspaces, the generated `collections/server` and `collections/browser` entries, and the `index` option of the Next.js and Vite plugins.
- `fumadocs-mdx`: removed `fumadocs-mdx/runtime/server`, `fumadocs-mdx/runtime/browser` and `fumadocs-mdx/runtime/types`.
- `fumadocs-mdx`: removed the `last-modified`, `json-schema` and `index-file` plugins, and the `doc.frontmatter` and `meta.transform` plugin hooks.
- `fumadocs-mdx`: removed the `fumadocs-mdx` command, `postInstall()`, and the `emit` and `configureServer` plugin hooks.
- `fumadocs-mdx`: added the `lastModified` option of doc collections, which reads the last Git commit date of each file.
- `fumadocs-mdx`: schemas validate where the collection is imported, and their defaults and transforms apply to frontmatter in code and meta files in code.
- `fumadocs-mdx`: the context of a schema function no longer has `source`.
- `fumadocs-mdx`: `getPage(path, params)` returns `undefined` at params that the file doesn't list.
- `fumadocs-mdx`: frontmatter in code and meta files in code run as modules of your app, not at build time.

### Fewer dependencies

- Removed unused and type-only dependencies.
- `fumadocs-twoslash` takes `@types/hast` as an optional peer dependency, like `fumadocs-core`.

### Collection types in `fumadocs-mdx/macro`

- `fumadocs-mdx/macro` exports the types of collections and entries, so projects with `declaration: true` can name them.

### Nearest `staticParams` of path params

- `fumadocs-core`: refactored path params: each `[name]` takes its values from the nearest list, so a page's own `staticParams` replace the list of its folder instead of narrowing it.
- `fumadocs-core`: the `staticParams` of shared meta files (`meta.$.json`) apply to path params.
- `fumadocs-core`: a shared `meta.$.json` next to a localized meta file like `meta.cn.json` no longer throws in a dynamic folder, and works like in a normal folder.
- `fumadocs-core`: refactored file priority with i18n: a file of the locale takes priority over a shared file (`$`), and a shared file over a file of the fallback locale, regardless of their order in the source.
- `fumadocs-core`: added `getFolderParams()`, which lists the params of dynamic folders for content sources that run meta files ahead of the loader.
- `fumadocs-mdx`: meta files in code run for each folder generated for the pages of their folder.
- `@fumadocs/local-content`: meta files in code run for each folder generated for the pages of their folder.
- `@fumadocs/astro`: meta files in code run for each folder generated for the pages of their folder, and outside dynamic folders like in Fumadocs MDX.

## fumadocs-mdx@15.6.6

### Deterministic `.source` files

- Generate the same `.source` files for the same content, including the order of dynamic collections.

### Replace the deprecated yuku packages

- Parse code with `@fumari/oxc-wasm`, one WebAssembly module for every platform.
- `remarkTs2js()` and `remarkTypeScriptToJavaScript()` keep the code as written in the JavaScript tab, with its comments and blank lines, and drop imports that only types use.
- A `ts2js` code block with an enum, a namespace with values or a parameter property fails with an error, while blocks that only `disableTrigger` converts stay TypeScript.

### Frontmatter in code parsed like its page

- `fumadocs-mdx` finds frontmatter in code with the parser of the page's compiler, including Sätteri with the Markdown features of its collection.
- `@fumadocs/astro` parses frontmatter in code and link references with the Markdown features of the project, so pages with math or other enabled syntax load.

## fumadocs-mdx@15.6.5

### Bun plugin in `Bun.build`

- The Bun plugin also works as a bundler plugin of `Bun.build`, including the Macro API.

### `$schema` insertion of the JSON Schema plugin

- With `insert: true`, the JSON Schema plugin only writes `$schema` into new JSON meta files, and leaves new `meta.ts`, `meta.js` and YAML meta files as they are.

## fumadocs-mdx@15.6.4

### Macro collections in workspace packages

- Declare macro collections in a workspace package and import them from several apps, each loading its own content.
- Fix `!` patterns in the `files` option of collections not excluding files on Vite.
- Accept `rehypeCodeOptions` without `themes`, the defaults fill in the rest.

### Fix `baseDir` with the `dir` parser

- A source with `baseDir` keeps its languages with `parser: 'dir'`.

## fumadocs-mdx@15.6.3

### Smaller builds of MDX pages

- The webpack/Turbopack loader no longer returns a source map of its own generated code, which cut about 1 GB of build memory on a large site.

## fumadocs-mdx@15.6.2

### Setup for AI agents

- CLI prompts don't wait without a terminal: a missing choice fails with the flag and its values, confirmations take their default, and existing files are kept unless `--yes` is passed.
- The CLI fails with a clear message where it finds no supported framework, instead of setting up Next.js.
- The CLI detects Radix UI from a plain `fumadocs-ui` dependency.
- `init --i18n` on a static Next.js site keeps the locale in URLs and writes no proxy.
- The duplicated slugs error names both files.
- The macro error of Fumadocs MDX explains how to load content outside the bundler.
- New projects include an `AGENTS.md` that links the Fumadocs docs for AI agents.
- The CLI and `create-fumadocs-app` print plain lines instead of spinner frames without a terminal.
- `create-fumadocs-app` names the file to set the site name and GitHub repository, and names the package after the current folder when created in `.`.
- The `path` that a collection schema function receives is documented as absolute.

### Macro outside node_modules in Turbopack

- With Turbopack, `createMDX()` no longer runs the `fumadocs-mdx/macro` transform on modules in `node_modules`, like with webpack and as the `macro.include` option documents.

## fumadocs-mdx@15.6.1

### Client loader types

- `createClientLoader()` of browser collections types the `frontmatter`, `default` and other exports of a page again, instead of `unknown`.

## fumadocs-mdx@15.6.0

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

## fumadocs-mdx@15.5.3

### Meta Files with the Macro on Vite

- Vite builds with the React plugin load JSON meta files of macro collections again.
- The macro reports options set through a spread, instead of ignoring them.

## fumadocs-mdx@15.5.2

### Frontmatter and Meta Files in Code

- An MDX page can export `frontmatter`, merged into its frontmatter and validated by the schema. On a dynamic page, it reads the params as `props`.
- Meta files can be modules, like `meta.ts`. The meta file of a dynamic folder can export a function of the folder's params.

### Path params and `<show>`

- A folder or file named `[name]` makes a page for each value listed in `staticParams` of its meta file or frontmatter.
- Each page is compiled for its params, read as `props`, and a file at a static path replaces the page of its value.
- `<show when={...}>` shows content on a condition. Conditions on params and inlined env vars are decided before headings, TOC, search and Markdown.
- The `define` option of Remark Show sets the values resolved at build time, like Vite's `define`, also per page.
- Custom sources give a dynamic file `dataAt()`, and `getStaticParams()` lists its params from any storage.

## fumadocs-mdx@15.5.1

### Components per page in press plugins

- The press plugins of Fumadocs MDX, Obsidian, Notion and Sanity accept `components` as a function of the page, typed by the pages of the site.

## fumadocs-mdx@15.5.0

### Aliases in macro collections on Vite

- Collections of `fumadocs-mdx/macro` resolve the Vite aliases of your app, like `resolve.tsconfigPaths`.

### Framework plugin

- Added `mdxPlugin()` as the default export of `fumadocs-mdx/press`: it renders the pages of Fumadocs MDX collections in frameworks running `fumadocs-core/framework/plugin`, with your MDX `components` and relative links resolved.

### Faster Vite RSC builds

- Vite builds with React Server Components compile MDX files faster.

## fumadocs-mdx@15.4.10

### `remarkInclude` in `fumadocs-core`

`<include>` moved from Fumadocs MDX to `fumadocs-core/mdx-plugins/remark-include`, a unified plugin for any MDX or Markdown pipeline.

- `fumadocs-mdx/config` still exports `remarkInclude`, forwarded from `fumadocs-core`.
- `getProcessor` parses included files by their format, like a `.md` file included in an `.mdx` page.
- Headings in an included section get IDs unique among the page's own headings.
- Circular includes throw instead of hanging, and included code files no longer end with an empty line.
- `fumadocs-mdx` requires `fumadocs-core` 16.17.8.

## fumadocs-mdx@15.4.9

### Turbopack loader warnings

- Next.js 16.4 builds no longer warn `Module not found: Can't resolve <dynamic>` for the config imports of the loaders.

## fumadocs-mdx@15.4.8

### Imports across Windows drives

- `remarkImage` and generated `.source` files import files on another drive or a UNC path by their absolute path.
- Generated imports of files in dot-folders are prefixed with `./`.

Fix [#3723](https://github.com/fuma-nama/fumadocs/issues/3723)

## fumadocs-mdx@15.4.7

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

## fumadocs-mdx@15.4.6

### Keep collection `dir` outside the project in file paths

When a collection's `dir` was outside the project (e.g. `../content/docs`), the leading `../` was dropped from `info.fullPath` and `absolutePath`, so `getText('raw')` failed with `ENOENT`.

Fix [#3623](https://github.com/fuma-nama/fumadocs/issues/3623)

## fumadocs-mdx@15.4.5

### Stop recrawling `node_modules` on every Vite config resolution

The config hook of `fumadocs-mdx/vite` walked the dependency tree below Fumadocs packages once per chain reaching a package, so a docs app with a few Fumadocs packages read ~10k `package.json` files (~0.9s) each time Vite resolved its config, which it does once per build environment.

The crawl now visits each package once, breadth-first, and still records the shortest chain to every CommonJS dependency (`fumadocs-ui > @base-ui/react > use-sync-external-store/shim` and friends). The result is memoized for the process until the package manager's install state changes, so a build with several environments crawls once.

## fumadocs-mdx@15.4.4

### Sort glob results for deterministic codegen

`fumadocs-mdx`'s Node codegen now sorts glob-matched files before generating collections, so the output (and anything derived from `getPages()`) is stable across builds of unchanged content. The Vite codegen path was checked separately: Vite's own `import.meta.glob` already sorts matched files internally, so it did not need the same fix.

## fumadocs-mdx@15.4.3

### Fix `experimentalBuildCache` bloating frontmatter-only imports

With a warm build cache, `?only=frontmatter` imports were served the fully compiled page from cache instead of the frontmatter module, so every page was bundled two more times. The cache now only applies to full compilations.

## fumadocs-mdx@15.4.2

### Fix the `_mdast` export with `removePosition`

```ts
// fumadocs-mdx collection config
postprocess: {
  includeMDAST: { removePosition: true },
},
```

This exported `_mdast` with no value, and `getMDAST()` then reported that `includeMDAST` was disabled. `removePosition` strips positions in place and returns nothing, so `JSON.stringify` received `undefined`.

The tree is now cloned, stripped, and serialized from the clone.

### Fix `SOURCEMAP_BROKEN` warnings on Vite

With `build.sourcemap` enabled, Vite warned once per content and meta file because the loaders returned no source map. They now return an empty map when nothing is generated.

Source maps for MDX stay opt-in, pass `SourceMapGenerator` from `source-map` to MDX options:

```ts
import { SourceMapGenerator } from 'source-map';

export default defineConfig({
  mdxOptions: {
    SourceMapGenerator,
  },
});
```

## fumadocs-mdx@15.4.1

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## fumadocs-mdx@15.4.0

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

## fumadocs-mdx@15.3.1

### Scope `lastModified` git log to the content directory

`git log` is scoped to the collection's content directory instead of buffering the repository's entire history in every worker.

### Fix Vite dev server crash on declaration-only dependencies

The injected Vite config no longer pre-bundles packages without runtime JavaScript, such as `@types/mdx`. Pre-bundling them made esbuild parse `.d.ts` files and fail on imports that only exist in type space, crashing the dev server.

### Encode `import.meta.glob` query values

The Vite codegen passed the query to `import.meta.glob` as an object, letting the bundler serialize it. Rolldown inlines the values as-is, so a macro id such as `src/lib/source.ts#docs` left an unescaped `/` in the content file's module id and relative imports from that module (e.g. images from `![Banner](/logo.png)`) failed to resolve, since the importer's directory is derived from the raw id.

The query is now serialized (and percent-encoded) by Fumadocs itself, matching what the Node.js codegen already did.

## fumadocs-mdx@15.3.0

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

## fumadocs-mdx@15.2.3

### Fix Base UI's `use-sync-external-store` breaking Vite dev servers

The Vite config is now derived from your project's own dependencies at startup, instead of being generated ahead of time against ours.

Builds keep the alias that replaces the shim with React, which is now applied only there. Pre-bundling is a dev server feature, and on builds a bundler that leaves the shim's `require('react')` in place gives it a second React instance whose hook dispatcher is null, breaking every component with a Base UI store.

## fumadocs-mdx@15.2.2

### Support thenable Next.js config

Allow the promises to be awaited.

## fumadocs-mdx@15.2.1

### Support simpler `fumadocsMdx` vite plugin usage

Use the `fumadocsMdx` method instead for better syntax around macro usage.

### Support browser helpers for Macro API

Use preload & lazy body renderer on non-rsc environment.

## fumadocs-mdx@15.2.0

### Support Macro API

Use `fumadocs-mdx/macro` to define collections, and enable the macro-style API from bundler plugin (e.g. `createMDX`) using the `include` option.

## fumadocs-mdx@15.1.1

### Migrate from `js-yaml` to `yaml`

## fumadocs-mdx@15.1.0

### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

## fumadocs-mdx@15.0.13

### Require `collection` query param at regex matching

Instead of passing through all JSON/YAML files, the meta loader now requires `collection` query param to be triggered.

# next-docs-mdx

## 15.0.12

### Patch Changes

- 9b9545f: Add package issue tracker metadata.
- Updated dependencies [9b9545f]
  - fumadocs-core@16.10.0

## 15.0.11

### Patch Changes

- 2d65ceb: Support hot reload in `source.config.ts` with Vite plugin

## 15.0.10

### Patch Changes

- d35d0d6: Respect `root` in Vite config
- Updated dependencies [42f0255]
- Updated dependencies [a807798]
  - fumadocs-core@16.9.3

## 15.0.9

### Patch Changes

- cd04425: Support `_fumadocs_skipViteConfig` internal flag

## 15.0.8

### Patch Changes

- dca5b49: Fix compatibility with `?raw` query string
- Updated dependencies [e77b9b3]
- Updated dependencies [334c8fd]
  - fumadocs-core@16.9.1

## 15.0.7

### Patch Changes

- 768b676: Standardize `structuredData` in page data
- Updated dependencies [768b676]
  - fumadocs-core@16.8.12

## 15.0.6

### Patch Changes

- da4a81a: Update vite configs

## 15.0.5

### Patch Changes

- 1fb6a61: Support custom base directory for content sources

## 15.0.4

### Patch Changes

- 819b6ec: Support Rolldown integration

## 15.0.3

### Patch Changes

- 2569154: Pre-generate Vite config to prevent CJS compat issues
- Updated dependencies [062beab]
- Updated dependencies [505cfe0]
  - fumadocs-core@16.8.10

## 15.0.2

### Patch Changes

- 298ac97: fix compatibility issues with Vite RSC
- b212481: remove vitefu from inline deps

## 15.0.1

### Patch Changes

- 91cac42: remove unused deps
- 3696a7e: Make source config optional in Vite plugin
- Updated dependencies [2ca3eab]
  - fumadocs-core@16.8.9

## 15.0.0

### Major Changes

- 3de9dfe: **Require ESM for `next.config`**

  Modern Node.js now supports `next.config.mts` format, compatibility layer is no longer needed.

- 3de9dfe: Raise minimum `fumadocs-core` version to `16.7.0`

### Patch Changes

- 5745fcf: Support better Node.js loader registry
  - fumadocs-core@16.8.8

## 14.3.2

### Patch Changes

- 79d3209: Deprecate forwarded schemas at `fumadocs-mdx/config`, recommend `fumadocs-core/source/schema` instead.
- Updated dependencies [79d3209]
  - fumadocs-core@16.8.5

## 14.3.1

### Patch Changes

- a744f9f: Support frontmatter parsing at core-level

## 14.3.0

### Minor Changes

- fa9f678: **Make Next.js config ESM only**

  Newer Next.js supported `.mts` extension for Next.js config files, see [Next.js docs](https://nextjs.org/docs/app/api-reference/config/typescript#using-nodejs-native-typescript-resolver-for-nextconfigts) for more info.

## 14.2.14

### Patch Changes

- eb62304: Make `mdx-remote` optional for dynamic mode
- Updated dependencies [e1567e2]
- Updated dependencies [9a200c8]
- Updated dependencies [c731a92]
- Updated dependencies [a4189ce]
  - fumadocs-core@16.7.15

## 14.2.13

### Patch Changes

- 2d8f596: fix `npm pack` skipping nested `node_modules`
- Updated dependencies [2d8f596]
  - @fumadocs/mdx-remote@1.4.8
  - fumadocs-core@16.7.14

## 14.2.12

### Patch Changes

- 690ddb9: bundle more deps
- Updated dependencies [690ddb9]
  - @fumadocs/mdx-remote@1.4.7
  - fumadocs-core@16.7.13

## 14.2.11

### Patch Changes

- 3144149: Fix dynamic index generation so generated `dynamic.ts` imports `node:path` and passes lazy entries to `create.doc()` / `create.docs()` as arrays.
- Updated dependencies [f45d703]
- Updated dependencies [45aa454]
  - fumadocs-core@16.7.0

## 14.2.10

### Patch Changes

- c2678c0: Improve `llms.txt` generation via `remark-llms` plugin
- Updated dependencies [c2678c0]
- Updated dependencies [417f07a]
- Updated dependencies [bb07706]
- Updated dependencies [f065406]
  - fumadocs-core@16.6.17

## 14.2.9

### Patch Changes

- 5453502: use Shiki.js v4
- Updated dependencies [5453502]
  - @fumadocs/mdx-remote@1.4.6
  - fumadocs-core@16.6.8

## 14.2.8

### Patch Changes

- 1a614de: enforce MDX stringifier by default
- Updated dependencies [1a614de]
- Updated dependencies [6ab6692]
  - fumadocs-core@16.6.5

## 14.2.7

### Patch Changes

- c22f6ee: bump tsdown
- Updated dependencies [c22f6ee]
  - @fumadocs/mdx-remote@1.4.5
  - fumadocs-core@16.5.2

## 14.2.6

### Patch Changes

- 339dedf: Add heading IDs into processed markdown by default

## 14.2.5

### Patch Changes

- 0765817: improve `useContent()` for optional props on browser loader
- Updated dependencies [5dec9d0]
  - fumadocs-core@16.4.7

## 14.2.4

### Patch Changes

- 689d31e: Improve error message
- b16a32f: Switch to tsdown for bundling
- Updated dependencies [590d36a]
- Updated dependencies [98d38ff]
- Updated dependencies [446631d]
- Updated dependencies [b16a32f]
  - fumadocs-core@16.4.2
  - @fumadocs/mdx-remote@1.4.4

## 14.2.3

### Patch Changes

- 3a8b9b0: support Vite 8 `moduleType` option
  - fumadocs-core@16.4.1

## 14.2.2

### Patch Changes

- 2de6151: add `@types/react` to peer dep
  - fumadocs-core@16.3.2

## 14.2.1

### Patch Changes

- 3a5b077: hotfix Vite bundling

## 14.2.0

### Minor Changes

- 8ce2c70: Add VS Code-style #region / #endregion support to <include /> for code files

## 14.1.1

### Patch Changes

- adaf9ae: hotfix Windows path escape

## 14.1.0

### Minor Changes

- fc0e3db: Support Workspaces API [Experimental]

### Patch Changes

- Updated dependencies [ef8eb6c]
- Updated dependencies [e0c4c3a]
- Updated dependencies [4e2bca7]
  - fumadocs-core@16.2.3

## 14.0.4

### Patch Changes

- f59339b: Fix `last-modified` plugin date checking
  - fumadocs-core@16.2.0

## 14.0.3

### Patch Changes

- f362ea1: Fix Webpack warnings (they require absolute paths for dependencies)
- Updated dependencies [fe380da]
- Updated dependencies [ade44d0]
  - fumadocs-core@16.0.15

## 14.0.2

### Patch Changes

- 59743c0: Use `remarkStructure().exportAs` option to export `structuredData`
- 59743c0: only provide CJS fallback for Next.js
- Updated dependencies [c3b8474]
  - fumadocs-core@16.0.14

## 14.0.1

### Patch Changes

- 52dabc3: Support type-safe collection generation
  - fumadocs-core@16.0.13

## 14.0.0

### Major Changes

- 7b450d6: **Change `postInstall()` signature to `postInstall({ configPath, outDir, ... })`**

  This allows more options for `postInstall` command.

- a312d3a: **Replace `getDefaultMDXOptions()` with `applyMdxPreset()`**

  This allows Fumadocs MDX to support more presets in the future, and adjust presets for dynamic mode.

  ```ts
  // source.config.ts
  import { defineCollections, applyMdxPreset } from "fumadocs-mdx/config";
  import { myPlugin } from "./remark-plugin";

  export const blog = defineCollections({
    type: "doc",
    mdxOptions: applyMdxPreset({
      remarkPlugins: [myPlugin],
      // You can also pass a function to control the order of remark plugins.
      remarkPlugins: (v) => [myPlugin, ...v],
    }),
  });
  ```

- bc93578: **Replace `lastModifiedTime` option with `lastModified` plugin.**

  If you've `lastModifiedTime` option enabled before, migrate to the plugin instead.

  ```ts
  // source.config.ts
  import { defineConfig } from "fumadocs-mdx/config";
  import lastModified from "fumadocs-mdx/plugins/last-modified";

  export default defineConfig({
    plugins: [lastModified()],
  });
  ```

- 2f7e4d8: **Drop support for multiple `dir` in same collection**

  Consider using `files` instead for filtering files.

  ```ts
  // source.config.ts
  import { defineDocs } from "fumadocs-mdx/config";

  export const docs = defineDocs({
    dir: "content/guides",
    docs: {
      files: ["./i-love-fumadocs/**/*.{md,mdx}"],
    },
  });
  ```

- a312d3a: **No longer generate `extractedReferences` by default**

  You can enable it from `postprocess` option.

  ```ts
  // source.config.ts
  import { defineDocs } from "fumadocs-mdx/config";

  export const docs = defineDocs({
    docs: {
      postprocess: {
        extractLinkReferences: true,
      },
    },
  });
  ```

- b963021: **[Vite] rename `generateIndexFile` option to `index`**

### Patch Changes

- 97722c6: Fix meta file validation on Bun.
- b963021: [Internal] Make `index-file` a plugin and optimize re-generations.
- Updated dependencies [c5c00e9]
  - fumadocs-core@16.0.12

## 13.0.8

### Patch Changes

- 58bf979: [Bun Loader] Support dynamic require of meta files
- Updated dependencies [ff68f69]
- Updated dependencies [00058c8]
  - fumadocs-core@16.0.11

## 13.0.7

### Patch Changes

- 30b1b11: Temporary workaround for `vite:json` plugin conflicts
- Updated dependencies [733b01e]
  - fumadocs-core@16.0.10

## 13.0.6

### Patch Changes

- 40176ce: Support `disableMetaFile` option in Bun plugin
  - fumadocs-core@16.0.9

## 13.0.5

### Patch Changes

- ad38466: add support next.config.mts for mdx

## 13.0.4

### Patch Changes

- 27fc4ed: [Internal] improve mutability of `LoadedConfig` for plugins
- f5bc4aa: Fix Bun missing query strings
- 61b90c8: Always transform meta files in collection, this includes runtime loaders like Node.js and Bun.
- d1e43f4: Support re-generating index file when using runtime: bun | node
- Updated dependencies [f97cd1e]
- Updated dependencies [f7e15e2]
  - fumadocs-core@16.0.7

## 13.0.3

### Patch Changes

- cd087d2: fix hot reload
- 94d1ad5: Support generating extra index file for browser (workaround for Cloudflare Vite issues)
- Updated dependencies [b95b0cf]
  - fumadocs-core@16.0.6

## 13.0.2

### Patch Changes

- ee4ad3d: Always format file paths into POSIX for Vite

## 13.0.1

### Patch Changes

- 56332df: Support plugins in Webpack loader environment: now plugins can apply changes on MDX options too.
- 91add4f: Plugin `json-schema`: support inserting `$schema` to JSON files
- cffd4c2: Lazy update index files on Next.js
  - fumadocs-core@16.0.3

## 13.0.0

### Major Changes

- 8d0c164: **Move `createMDXSource` and `resolveFiles` from `fumadocs-mdx` to `fumadocs-mdx/runtime/next`**
- 3caa5cd: **Vite: move `source.generated.ts` to `.source/index.ts`**

  **Why:**
  - with Fumadocs MDX Plugins, we want to unify the output directory across Vite & Next.js.
  - `source.generated.ts` looks ugly compared by `.source`.

  **Migrate:**
  - run dev server/typegen to generate a `.source` folder.
  - import it over the original `source.generated.ts`.
  - note that both docs and `create-fumadocs-app` are updated to `.source` folder.

### Minor Changes

- 29ce826: Support JSON Schema plugin (`fumadocs-mdx/plugins/json-schema`)
- 3caa5cd: **Support Plugins API**

  Fumadocs MDX is mostly a bundler plugin meant to be used with tools like Vite and Turbopack.

  With Fumadocs MDX Plugins, you can extend Fumadocs MDX without worrying the underlying bundler.
  It is designed for:
  - Generate files from config (e.g. types, index files, JSON schemas)
  - Modify received config

### Patch Changes

- 81fa875: Fix `includeProcessedMarkdown` cannot stringify MDX nodes
- 575cfb8: Include unravel plugin into `remark-include` parsing step, this ensures the parsed results are consistent with normal MDX.js processor output.
- 1f1c787: Add `useContent` API to client loader for avoiding Lint errors
- 9051574: Support `postprocess.includeMDAST` option
- a5df956: Support `runtime: bun` and `runtime: node` in Vite index file generation
- 5210f18: Support Fumadocs 16 in `peerDependencies`.
- Updated dependencies [230c6bf]
- Updated dependencies [851897c]
- Updated dependencies [4049ccc]
- Updated dependencies [429c41a]
- Updated dependencies [5210f18]
- Updated dependencies [cbc93e9]
- Updated dependencies [42f09c3]
- Updated dependencies [55afd8a]
- Updated dependencies [5210f18]
  - fumadocs-core@16.0.0
  - @fumadocs/mdx-remote@1.4.3

## 12.0.3

### Patch Changes

- a55177c: Remove `Override` type utility on output collection types
- Updated dependencies [ce2be59]
- Updated dependencies [31b9494]
  - fumadocs-core@15.8.4

## 12.0.2

### Patch Changes

- a3a14e7: Bump deps
- Updated dependencies [a3a14e7]
  - @fumadocs/mdx-remote@1.4.1
  - fumadocs-core@15.8.3

## 12.0.1

### Patch Changes

- af50bc8: Support customising index file output path in Vite
- 5fc9ee4: Support `remark-directive` for Include API
- 4b9871d: MDX Async mode: read file content on load
- Updated dependencies [655bb46]
- Updated dependencies [d1ae3e8]
- Updated dependencies [6548a59]
- Updated dependencies [51268ec]
- Updated dependencies [51268ec]
  - fumadocs-core@15.8.0

## 12.0.0

### Major Changes

- f11f89d: **[Next.js] Rename APIS**

  On page data:
  - `_file` -> `info`.
  - `_file.absolutePath` -> `info.fullPath`.

- effe43d: **Drop support for Zod 3 schemas**

  Zod 3 schemas are still allowed, but you cannot no longer extend on the Zod 4 schemas provided by Fumadocs.

- 2862a10: **[Next.js] Removed `content` on page data in favour of `getText()`.**

### Minor Changes

- 22e0fec: **Support `getText()` & Postprocess API**
- 2862a10: Unify doc collection entry for both Vite and Next.js integrations

## 11.10.1

### Patch Changes

- da095ac: Refactor internal export paths
- 854d4ef: Export `postInstall()` function from `fumadocs-mdx/vite`
- Updated dependencies [982aed6]
  - fumadocs-core@15.7.13

## 11.10.0

### Minor Changes

- ea13374: Support runtime loaders: Node.js, Bun

### Patch Changes

- Updated dependencies [846b28a]
- Updated dependencies [2b30315]
  - fumadocs-core@15.7.12

## 11.9.1

### Patch Changes

- 64d0169: hotfix node.js imports at global scope

## 11.9.0

### Minor Changes

- d193152: Support `absolutePath` on Vite

### Patch Changes

- 2566eef: Support postinstall script on Vite
- Updated dependencies [c948f59]
  - fumadocs-core@15.7.10

## 11.8.3

### Patch Changes

- 205d92d: Update dev server initialization for Next.js 15.5.1
- e4c12a3: Add Vite config for Fumadocs Core & UI automatically
- Updated dependencies [f65778d]
- Updated dependencies [e4c12a3]
  - fumadocs-core@15.7.8

## 11.8.2

### Patch Changes

- 9a3c23b: support auto-generated title based on `h1` heading
- 9cb829c: Support referencing heading in `<include>` without sections

## 11.8.1

### Patch Changes

- 5f2ec6e: Fix `remark-mdx-exports` plugin fallback
- Updated dependencies [6d97379]
- Updated dependencies [e776ee5]
  - fumadocs-core@15.7.3

## 11.8.0

### Minor Changes

- cfe2a5c: Support Async Mode for Vite

### Patch Changes

- c8f49d8: Include frontmatter into `page.data.content` by default
- Updated dependencies [514052e]
- Updated dependencies [e254c65]
- Updated dependencies [ec75601]
- Updated dependencies [e785f98]
- Updated dependencies [0531bf4]
- Updated dependencies [50eb07f]
- Updated dependencies [67df155]
- Updated dependencies [b109d06]
  - fumadocs-core@15.7.0

## 11.7.5

### Patch Changes

- c17fa03: Support creating a separate processor when `<include />` points to different Markdown format
- f43f714: Automatic fallback to Zod v3 when app has explicit v3 dependency
- Updated dependencies [569bc26]
- Updated dependencies [817c237]
  - fumadocs-core@15.6.10

## 11.7.4

### Patch Changes

- a0148f9: Remark Include: Support copying only a section

## 11.7.3

### Patch Changes

- 4f8f1d6: Add `vite/client` types in generated file
- 57224f4: Support last modified time for Vite

## 11.7.2

### Patch Changes

- e75ec55: Support last modified time for Vite

## 11.7.1

### Patch Changes

- f8000f4: Generate config based on Next.js version
- f45a1b6: Support Tanstack Router/Start via `createClientLoader`
- Updated dependencies [1b0e9d5]
  - fumadocs-core@15.6.6

## 11.7.0

### Minor Changes

- f8a58c6: Support `preset: minimal` to disable Fumadocs specific defaults
- e5cfa27: Stabilize Vite plugin support

### Patch Changes

- Updated dependencies [658fa96]
- Updated dependencies [f8a58c6]
  - fumadocs-core@15.6.5
  - @fumadocs/mdx-remote@1.4.0

## 11.6.11

### Patch Changes

- 73e07a5: bump zod to v4

## 11.6.10

### Patch Changes

- d0f8a15: Enable `remarkNpm` by default, replace `remarkInstall` with it.
- Updated dependencies [d0f8a15]
- Updated dependencies [84918b8]
- Updated dependencies [f8d1709]
  - fumadocs-core@15.6.0
  - @fumadocs/mdx-remote@1.3.4

## 11.6.9

### Patch Changes

- cd86f58: Hotfix Windows EOL being ignored
- Updated dependencies [7d1ac21]
  - fumadocs-core@15.5.3

## 11.6.8

### Patch Changes

- 7a45921: Add `absolutePath` and `path` properties to pages, mark `file` as deprecated
- 1b7bc4b: Add `@types/react` to optional peer dependency to avoid version conflict in monorepos
- 14e267b: Use custom util to parse frontmatter
- Updated dependencies [7a45921]
- Updated dependencies [1b7bc4b]
  - fumadocs-core@15.5.2
  - @fumadocs/mdx-remote@1.3.3

## 11.6.7

### Patch Changes

- a5c283f: Support `outDir` option on `createMDX()`
- Updated dependencies [b4916d2]
- Updated dependencies [8738b9c]
- Updated dependencies [a66886b]
  - fumadocs-core@15.5.1

## 11.6.6

### Patch Changes

- cd42e78: Support last modified time on Async Mode
- Updated dependencies [1b999eb]
- Updated dependencies [961b67e]
- Updated dependencies [7d78bc5]
  - fumadocs-core@15.4.0

## 11.6.5

### Patch Changes

- a6c909b: Removed unused devDependencies and migrated from `fast-glob` to `tinyglobby`
- Updated dependencies [a6c909b]
  - @fumadocs/mdx-remote@1.3.2
  - fumadocs-core@15.3.4

## 11.6.4

### Patch Changes

- 4ae7b4a: Support MDX in codeblock tab value
- Updated dependencies [4ae7b4a]
  - @fumadocs/mdx-remote@1.3.1
  - fumadocs-core@15.3.3

## 11.6.3

### Patch Changes

- 4de7fe7: Fix `meta.{locale}` file being excluded from `defineDocs`
- Updated dependencies [c05dc03]
  - fumadocs-core@15.3.0

## 11.6.2

### Patch Changes

- 16c7566: Improve error handling logic on parsing meta entries
- 7b89faa: Add `page.data.content` to sync mode
  - fumadocs-core@15.2.13

## 11.6.1

### Patch Changes

- 434ccb2: Improve performance
  - fumadocs-core@15.2.9

## 11.6.0

### Minor Changes

- 7fcf612: Require Next.js 15.3.0 or above

### Patch Changes

- Updated dependencies [ec85a6c]
- Updated dependencies [e1a61bf]
  - fumadocs-core@15.2.7

## 11.5.8

### Patch Changes

- 6c5e47a: add default types for collection without schema
- Updated dependencies [1057957]
  - fumadocs-core@15.2.4

## 11.5.7

### Patch Changes

- 5163e92: Support reusing codeblocks in `<include>`
- Updated dependencies [c5add28]
- Updated dependencies [6493817]
- Updated dependencies [f3cde4f]
- Updated dependencies [7c8a690]
- Updated dependencies [b812457]
  - fumadocs-core@15.1.1
  - @fumadocs/mdx-remote@1.2.1

## 11.5.6

### Patch Changes

- 927ee8b: Fix hot reload
  - fumadocs-core@15.0.9

## 11.5.5

### Patch Changes

- e6df8aa: Improve performance
  - fumadocs-core@15.0.8

## 11.5.4

### Patch Changes

- fc5d7c0: Compile Meta files into inline JSON objects
- Updated dependencies [5deaf40]
  - fumadocs-core@15.0.7

## 11.5.3

### Patch Changes

- 65ae933: Fix dependencies

## 11.5.2

### Patch Changes

- c571417: Improve performance
- be3acf4: Improve types
  - fumadocs-core@15.0.5

## 11.5.1

### Patch Changes

- 3730739: Fix types errors

## 11.5.0

### Minor Changes

- 233a2d1: Support Standard Schema for collection `schema`
- 432c7bd: Support `defineDocs` without re-exporting `docs` and `meta` collections

### Patch Changes

- Updated dependencies [69f20cb]
  - @fumadocs/mdx-remote@1.2.0
  - fumadocs-core@15.0.3

## 11.4.1

### Patch Changes

- a8e9e1f: Bump deps
  - fumadocs-core@15.0.2

## 11.4.0

### Minor Changes

- 421166a: Improve performance, remove unused imports

### Patch Changes

- 421166a: Fix Fumadocs 14 compatibility issues
  - fumadocs-core@15.0.1

## 11.3.2

### Patch Changes

- a89d6e0: Support Fumadocs v15
- d6781cc: Fix incorrect line number with frontmatter on dev mode
- Updated dependencies [5b8cca8]
- Updated dependencies [a763058]
- Updated dependencies [581f4a5]
  - fumadocs-core@15.0.0

## 11.3.1

### Patch Changes

- 69bd4fe: Fix nested references for `<include />`
- Updated dependencies [bb73a72]
- Updated dependencies [69bd4fe]
  - fumadocs-core@14.7.4

## 11.3.0

### Minor Changes

- a4eb326: Deprecate `generateManifest` option: use a route handler to export build time information

### Patch Changes

- 7cc9f1f: Support CommonJs usage temporarily

## 11.2.3

### Patch Changes

- 0a5b08c: Fix alias imports
- Updated dependencies [72dc093]
  - fumadocs-core@14.7.1

## 11.2.2

### Patch Changes

- 97ed36c: Improve default settings
- Updated dependencies [97ed36c]
  - fumadocs-core@14.7.0

## 11.2.1

### Patch Changes

- 3445182: Fix `include` hot-reload issues
- Updated dependencies [b71064a]
  - fumadocs-core@14.6.4

## 11.2.0

### Minor Changes

- bd0a140: Support reusing content with `include` tag

### Patch Changes

- fumadocs-core@14.6.3

## 11.1.2

### Patch Changes

- fe36593: Fix global config types

## 11.1.1

### Patch Changes

- 164b9e6: Fix non-absolute `dir` option
- Updated dependencies [1573d63]
  - fumadocs-core@14.1.1

## 11.1.0

### Minor Changes

- 28a9c3c: Migrate loaders to ESM only

## 11.0.0

### Major Changes

- e094284: **Require Fumadocs v14**

### Patch Changes

- fumadocs-core@14.0.1

## 10.1.0

### Minor Changes

- 5cef1f1: Move `dir` option from `defineDocs`
- e1ee822: Support hast nodes in `toc` variable
- df9e0e1: Support `async` output mode

### Patch Changes

- 9a964ca: expose `start` function from loader
- e612f2a: Make compatible with Next.js 15
- be820c4: Bump deps
- Updated dependencies [e45bc67]
- Updated dependencies [d9e908e]
- Updated dependencies [d9e908e]
- Updated dependencies [f949520]
- Updated dependencies [9a0b09f]
- Updated dependencies [9a0b09f]
- Updated dependencies [367f4c3]
- Updated dependencies [e1ee822]
- Updated dependencies [e612f2a]
- Updated dependencies [9a0b09f]
- Updated dependencies [d9e908e]
- Updated dependencies [8ef00dc]
- Updated dependencies [979e301]
- Updated dependencies [d9e908e]
- Updated dependencies [979e301]
- Updated dependencies [15781f0]
- Updated dependencies [be820c4]
- Updated dependencies [d9e908e]
  - fumadocs-core@14.0.0

## 10.0.2

### Patch Changes

- f21c871: Change cache path of manifest files
- Updated dependencies [78e59e7]
  - fumadocs-core@13.4.8

## 10.0.1

### Patch Changes

- 7e23388: Fix windows compatibility
  - fumadocs-core@13.4.5

## 10.0.0

### Major Changes

- ed83d01: **Support declarative collections**

  **why:** This allows Fumadocs MDX to be more flexible.

  **migrate:**

  You don't need `exports` anymore, properties are merged into one object by default.

  ```diff
  - page.data.exports.toc
  + page.data.toc

  - page.data.exports.default
  + page.data.body
  ```

  A `source.config.ts` is now required.

  ```ts
  import { defineDocs, defineConfig } from "fumadocs-mdx/config";

  export const { docs, meta } = defineDocs();

  export default defineConfig();
  ```

  The `mdx-components.tsx` file is no longer used, pass MDX components to body instead.

  Search indexes API is now replaced by Manifest API.

  Please refer to the docs for further details.

### Patch Changes

- 0c251e5: Bump deps
- Updated dependencies [7dabbc1]
- Updated dependencies [0c251e5]
- Updated dependencies [3b56170]
  - fumadocs-core@13.4.2

## 9.0.4

### Patch Changes

- 95dbba1: Support passing remark structure options
- Updated dependencies [95dbba1]
  - fumadocs-core@13.4.1

## 9.0.3

### Patch Changes

- c0d1faf: Store additional `_data` to search indexes
  - fumadocs-core@13.4.0

## 9.0.2

### Patch Changes

- 61b91fa: Improve Fumadocs OpenAPI support
- Updated dependencies [36b771b]
- Updated dependencies [61b91fa]
  - fumadocs-core@13.2.2

## 9.0.1

### Patch Changes

- c7aa090: Improve Fumadocs OpenAPI support
- Updated dependencies [17fa173]
  - fumadocs-core@13.2.1

## 9.0.0

### Major Changes

- 1f1989e: Support Fumadocs v13

### Patch Changes

- fumadocs-core@13.0.1

## 8.2.34

### Patch Changes

- c2d956b: Support mirror pages for symlinks of MDX file
  - fumadocs-core@12.5.3

## 8.2.33

### Patch Changes

- 78acd55: Use full mode on docs pages by default on OpenAPI generated pages
  - fumadocs-core@12.2.1

## 8.2.32

### Patch Changes

- 2eb68c8: Force a release of content sources
  - fumadocs-core@12.0.7

## 8.2.31

### Patch Changes

- 310e0ab: Move `fumadocs-core` to peer dependency
- Updated dependencies [053609d]
  - fumadocs-core@12.0.3

## 8.2.30

### Patch Changes

- fumadocs-core@12.0.2

## 8.2.29

### Patch Changes

- fumadocs-core@12.0.1

## 8.2.28

### Patch Changes

- Updated dependencies [98430e9]
- Updated dependencies [d88dfa6]
- Updated dependencies [ba20694]
- Updated dependencies [57eb762]
  - fumadocs-core@12.0.0

## 8.2.27

### Patch Changes

- Updated dependencies [1b8e12b]
  - fumadocs-core@11.3.2

## 8.2.26

### Patch Changes

- fumadocs-core@11.3.1

## 8.2.25

### Patch Changes

- 17e162e: Add `mdx` to page extensions by default
- Updated dependencies [917d87f]
  - fumadocs-core@11.3.0

## 8.2.24

### Patch Changes

- fumadocs-core@11.2.2

## 8.2.23

### Patch Changes

- fumadocs-core@11.2.1

## 8.2.22

### Patch Changes

- fumadocs-core@11.2.0

## 8.2.21

### Patch Changes

- 66a100d: Improve error messages
- Updated dependencies [88008b1]
- Updated dependencies [944541a]
- Updated dependencies [07a9312]
  - fumadocs-core@11.1.3

## 8.2.20

### Patch Changes

- fumadocs-core@11.1.2

## 8.2.19

### Patch Changes

- 8ef2b68: Bump deps
- Updated dependencies [8ef2b68]
- Updated dependencies [26f464d]
- Updated dependencies [26f464d]
  - fumadocs-core@11.1.1

## 8.2.18

### Patch Changes

- fumadocs-core@11.1.0

## 8.2.17

### Patch Changes

- Updated dependencies [98258b5]
  - fumadocs-core@11.0.8

## 8.2.16

### Patch Changes

- Updated dependencies [f7c2c5c]
  - fumadocs-core@11.0.7

## 8.2.15

### Patch Changes

- 5653d5d: Support customising heading id in headings
- 5653d5d: Support custom heading slugger
- Updated dependencies [5653d5d]
- Updated dependencies [5653d5d]
  - fumadocs-core@11.0.6

## 8.2.14

### Patch Changes

- fumadocs-core@11.0.5

## 8.2.13

### Patch Changes

- 7b61b2f: Migrate `fumadocs-ui` to fully ESM, adding support for ESM `tailwind.config` file
- Updated dependencies [7b61b2f]
  - fumadocs-core@11.0.4

## 8.2.12

### Patch Changes

- fumadocs-core@11.0.3

## 8.2.11

### Patch Changes

- fumadocs-core@11.0.2

## 8.2.10

### Patch Changes

- fumadocs-core@11.0.1

## 8.2.9

### Patch Changes

- Updated dependencies [2d8df75]
- Updated dependencies [92cb12f]
- Updated dependencies [f75287d]
- Updated dependencies [2d8df75]
  - fumadocs-core@11.0.0

## 8.2.8

### Patch Changes

- Updated dependencies [bbad52f]
  - fumadocs-core@10.1.3

## 8.2.7

### Patch Changes

- fumadocs-core@10.1.2

## 8.2.6

### Patch Changes

- Updated dependencies [779c599]
- Updated dependencies [0c01300]
- Updated dependencies [779c599]
  - fumadocs-core@10.1.1

## 8.2.5

### Patch Changes

- fumadocs-core@10.1.0

## 8.2.4

### Patch Changes

- e47c62f: Support customising included files in the map file
- Updated dependencies [e47c62f]
  - fumadocs-core@10.0.5

## 8.2.3

### Patch Changes

- fumadocs-core@10.0.4

## 8.2.2

### Patch Changes

- Updated dependencies [6f321e5]
  - fumadocs-core@10.0.3

## 8.2.1

### Patch Changes

- Updated dependencies [10e099a]
  - fumadocs-core@10.0.2

## 8.2.0

### Minor Changes

- 01155f5: Support generate search indexes in build time

### Patch Changes

- Updated dependencies [c9b7763]
- Updated dependencies [0e78dc8]
- Updated dependencies [d8483a8]
  - fumadocs-core@10.0.1

## 8.1.1

### Patch Changes

- Updated dependencies [b5d16938]
- Updated dependencies [321d1e1f]
  - fumadocs-core@10.0.0

## 8.1.0

### Minor Changes

- 1c388ca5: Support `defaultOpen` for folder nodes

### Patch Changes

- Updated dependencies [909b0e35]
- Updated dependencies [691f12aa]
- Updated dependencies [1c388ca5]
  - fumadocs-core@9.1.0

## 8.0.5

### Patch Changes

- fumadocs-core@9.0.0

## 8.0.4

### Patch Changes

- fumadocs-core@8.3.0

## 8.0.3

### Patch Changes

- 9bf5adb: Replace await imports with normal imports
- Updated dependencies [5c24659]
  - fumadocs-core@8.2.0

## 8.0.2

### Patch Changes

- fumadocs-core@8.1.1

## 8.0.1

### Patch Changes

- 6c5a39a: Rename Git repository to `fumadocs`
- Updated dependencies [6c5a39a]
- Updated dependencies [eb028b4]
- Updated dependencies [054ec60]
  - fumadocs-core@8.1.0

## 8.0.0

### Major Changes

- 1a346a1: **Enable `remark-image` plugin by default**

  You can add image embeds easily. They will be converted to static image imports.

  ```mdx
  ![banner](/image.png)
  ```

  Become:

  ```mdx
  import img_banner from "../../public/image.png";

  <img alt="banner" src={img_banner} />
  ```

- 2b11c20: **Rename to Fumadocs**

  `next-docs-zeta` -> `fumadocs-core`

  `next-docs-ui` -> `fumadocs-ui`

  `next-docs-mdx` -> `fumadocs-mdx`

  `@fuma-docs/openapi` -> `fumadocs-openapi`

  `create-next-docs-app` -> `create-fumadocs-app`

### Patch Changes

- Updated dependencies [2ea9437]
- Updated dependencies [cdff313]
- Updated dependencies [1a346a1]
- Updated dependencies [2b11c20]
  - fumadocs-core@8.0.0

## 7.1.2

### Patch Changes

- next-docs-zeta@7.1.2

## 7.1.1

### Patch Changes

- next-docs-zeta@7.1.1

## 7.1.0

### Patch Changes

- next-docs-zeta@7.1.0

## 7.0.0

### Major Changes

- 9929c5b: **Prefer `.map.ts` instead of `_map.ts`**

  Unless you have especially configured, now it uses `.map.ts` by default.

  ```diff
  - import map from "@/_map"
  + import map from "@/.map"
  ```

- 9929c5b: **Migrate to Source API**

  `fromMap` has been removed. Please use `createMDXSource` instead.

  ```ts
  import { map } from "@/.map";
  import { createMDXSource } from "next-docs-mdx";
  import { loader } from "next-docs-zeta/source";

  export const { getPage, getPages, pageTree } = loader({
    baseUrl: "/docs",
    rootDir: "docs",
    source: createMDXSource(map),
  });
  ```

### Minor Changes

- 8fd769f: **Support last modified timestamp for Git**

  Enable this in `next.config.mjs`:

  ```js
  const withNextDocs = createNextDocs({
    mdxOptions: {
      lastModifiedTime: "git",
    },
  });
  ```

  Access it via `page.data.exports.lastModified`.

### Patch Changes

- Updated dependencies [9929c5b]
- Updated dependencies [9929c5b]
- Updated dependencies [49201be]
- Updated dependencies [338ea98]
- Updated dependencies [4c1334e]
- Updated dependencies [9929c5b]
  - next-docs-zeta@7.0.0

## 6.1.0

### Patch Changes

- Updated dependencies [f39ae40]
  - next-docs-zeta@6.1.0

## 6.0.2

### Patch Changes

- 1845bf5: Fixes import path for next-docs-mdx/loader-mdx
  - next-docs-zeta@6.0.2

## 6.0.1

### Patch Changes

- next-docs-zeta@6.0.1

## 6.0.0

### Major Changes

- 69f8abf: **Make file paths relative to `rootDir` when resolving files**

  For a more simplified usage, the resolved file paths will be relative to `rootDir`.

  You can now generate slugs automatically depending on the root directory you have configured.

  ```ts
  const utils = fromMap(map, {
    rootDir: "ui",
    schema: {
      frontmatter: frontmatterSchema,
    },
  });
  ```

  The configuration above will generate `/hello` slugs for a file named `/content/ui/hello.mdx`, while the previous one generates `/ui/hello`.

- 9ef047d: **Pre-bundle page urls into raw pages.**

  This means you don't need `getPageUrl` anymore for built-in adapters, including `next-docs-mdx` and Contentlayer. It is now replaced by the `url` property from the pages array provided by your adapter.

  Due to this change, your old configuration might not continue to work.

  ```diff
  import { fromMap } from 'next-docs-mdx/map'

  fromMap({
  -  slugs: ...
  +  getSlugs: ...
  })
  ```

  For Contentlayer, the `getUrl` option is now moved to `createConfig`.

- 1c187b9: **Support intelligent schema types**

  The `validate` options is now renamed to `schema`.

  ```ts
  import { defaultSchemas, fromMap } from "next-docs-mdx/map";

  const utils = fromMap(map, {
    rootDir: "docs/ui",
    baseUrl: "/docs/ui",
    schema: {
      frontmatter: defaultSchemas.frontmatter.extend({
        preview: z.string().optional(),
      }),
    },
  });
  ```

  The `frontmatter` field on pages should be automatically inferred to your Zod schema type.

- 52b24a6: **Remove `/docs` from default root content path**

  Previously, the default root content path is `./content/docs`. All your documents must be placed under the root directory.

  Since this update, it is now `./content` by default. To keep the old behaviours, you may manually specify `rootContentPath`.

  ```js
  const withNextDocs = createNextDocs({
    rootContentPath: "./content/docs",
  });
  ```

  **Notice that due to this change, your `baseUrl` property will be `/` by default**

  ```diff
  const withNextDocs = createNextDocs({
  +  baseUrl: "/docs"
  })
  ```

- 2ff7581: **Rename configuration options**

  The options of `createNextDocs` is now renamed to be more flexible and straightforward.

  | Old             | New                                |
  | --------------- | ---------------------------------- |
  | `dataExports`   | `mdxOptions.valueToExport`         |
  | `pluginOptions` | `mdxOptions.rehypeNextDocsOptions` |

  `rehypePlugins` and `remarkPlugins` can also be a function that accepts and returns plugins.

### Minor Changes

- 55a2321: **Use `@mdx-js/mdx` to process MDX/markdown files.**

  You no longer need `@next/loader` and `@mdx-js/loader` to be installed on your project, `next-docs-mdx` will process files with `@mdx-js/mdx` directly.

  _This change will not break most of the projects_

### Patch Changes

- Updated dependencies [9ef047d]
  - next-docs-zeta@6.0.0

## 5.0.0

### Minor Changes

- de44efe: Migrate to Shikiji
- de44efe: Support code highlighting options

### Patch Changes

- Updated dependencies [de44efe]
- Updated dependencies [de44efe]
  - next-docs-zeta@5.0.0

## 4.0.9

### Patch Changes

- Updated dependencies [a883009]
  - next-docs-zeta@4.0.9

## 4.0.8

### Patch Changes

- Updated dependencies [e0c5c96]
  - next-docs-zeta@4.0.8

## 4.0.7

### Patch Changes

- b9af5ed: Update tsup & dependencies
- Updated dependencies [b9af5ed]
  - next-docs-zeta@4.0.7

## 4.0.6

### Patch Changes

- Updated dependencies [ff38f6e]
  - next-docs-zeta@4.0.6

## 4.0.5

### Patch Changes

- next-docs-zeta@4.0.5

## 4.0.4

### Patch Changes

- next-docs-zeta@4.0.4

## 4.0.3

### Patch Changes

- ba51a9f: Support custom slugs function
- 0cc10cb: Support custom build page tree options
- Updated dependencies [0cc10cb]
  - next-docs-zeta@4.0.3

## 4.0.2

### Patch Changes

- 347df32: Fix empty `baseUrl` unexpected behaviours
- ad7b8a8: Fully support custom root content directory paths
- 73f985a: Support `rootDir` API
  - next-docs-zeta@4.0.2

## 4.0.1

### Patch Changes

- 01b23e2: Support Next.js 14
- Updated dependencies [2da93d8]
- Updated dependencies [01b23e2]
  - next-docs-zeta@4.0.1

## 4.0.0

### Patch Changes

- Updated dependencies [6c4a782]
- Updated dependencies [6c4a782]
  - next-docs-zeta@4.0.0

## 4.0.0

### Patch Changes

- Updated dependencies [678cd3d]
- Updated dependencies [24245a3]
  - next-docs-zeta@4.0.0

## 3.0.0

### Patch Changes

- Updated dependencies [1043532]
- Updated dependencies [7a0690b]
- Updated dependencies [a4a8120]
  - next-docs-zeta@3.0.0

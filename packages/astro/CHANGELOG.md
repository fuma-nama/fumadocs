## @fumadocs/astro@0.5.2

### Include reference-style links in graph views

- Reference-style Markdown links now appear in graph views alongside inline links.

### Sätteri 0.12

- `satteri` ^0.12.0 is required.
- Text like `10:30`, `16:9` or `localhost:3000` no longer loses the part after the colon, including in heading IDs and image descriptions.
- Text directives like `:kbd[K]` are disabled by default. Set `features: { directive: true }` to use them in your plugins.
- `::leaf` and `:::container` directives work as before.

### Processed Markdown with recent Astro

- `getText('processed')` no longer returns an empty string for pages with components on recent versions of Astro.

## @fumadocs/astro@0.5.1

### Load the content of Astro sites with Factory again

- Astro 7.5.2 moved a generated file, so `factory check` failed with "Unexpected error while rendering". Update `@fumadocs/astro` and replace `factory.vite.ts` with `export { default } from '@fumadocs/astro/vite'`.

## @fumadocs/astro@0.5.0

### Fumadocs 17 support

- Support Fumadocs 17 in `peerDependencies`.

## @fumadocs/astro@0.4.1

### Smaller highlighted code in MDX

- MDX pages compile the tokens of code blocks into HTML, so pages are smaller and build faster: about 45% less build time on a 300-page site.
- The `span` of MDX components no longer applies to tokens, and `code` gets the HTML of a code block instead of children. Set `rehypeCodeOptions: { tokens: 'jsx' }` to keep them.
- `rehypeCode()` of `fumadocs-core` accepts the `tokens` option, and Sätteri uses it instead of its own.
- Deprecated `HighlightCompileOptions` of `@fumadocs/satteri/rehype-code`, use `RehypeCodeFromHighlighterOptions`.

## @fumadocs/astro@0.4.0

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

### Nearest `staticParams` of path params

- `fumadocs-core`: refactored path params: each `[name]` takes its values from the nearest list, so a page's own `staticParams` replace the list of its folder instead of narrowing it.
- `fumadocs-core`: the `staticParams` of shared meta files (`meta.$.json`) apply to path params.
- `fumadocs-core`: a shared `meta.$.json` next to a localized meta file like `meta.cn.json` no longer throws in a dynamic folder, and works like in a normal folder.
- `fumadocs-core`: refactored file priority with i18n: a file of the locale takes priority over a shared file (`$`), and a shared file over a file of the fallback locale, regardless of their order in the source.
- `fumadocs-core`: added `getFolderParams()`, which lists the params of dynamic folders for content sources that run meta files ahead of the loader.
- `fumadocs-mdx`: meta files in code run for each folder generated for the pages of their folder.
- `@fumadocs/local-content`: meta files in code run for each folder generated for the pages of their folder.
- `@fumadocs/astro`: meta files in code run for each folder generated for the pages of their folder, and outside dynamic folders like in Fumadocs MDX.

## @fumadocs/astro@0.3.2

### Replace the deprecated yuku packages

- Parse code with `@fumari/oxc-wasm`, one WebAssembly module for every platform.
- `remarkTs2js()` and `remarkTypeScriptToJavaScript()` keep the code as written in the JavaScript tab, with its comments and blank lines, and drop imports that only types use.
- A `ts2js` code block with an enum, a namespace with values or a parameter property fails with an error, while blocks that only `disableTrigger` converts stay TypeScript.

### Frontmatter in code parsed like its page

- `fumadocs-mdx` finds frontmatter in code with the parser of the page's compiler, including Sätteri with the Markdown features of its collection.
- `@fumadocs/astro` parses frontmatter in code and link references with the Markdown features of the project, so pages with math or other enabled syntax load.

## @fumadocs/astro@0.3.1

### Code blocks in Astro

- Show the title of code blocks.
- Render the Markdown content of components imported in MDX files with the MDX components, like code blocks in `<Step>`.

## @fumadocs/astro@0.3.0

### Code Blocks on Astro

- Code blocks are highlighted again, instead of rendering inside a second code block.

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

## @fumadocs/astro@0.2.2

### Path params and `<show>`

- A folder or file named `[name]` makes a page for each value listed in `staticParams` of its meta file or frontmatter.
- Each page is compiled for its params, read as `props`, and a file at a static path replaces the page of its value.
- `<show when={...}>` shows content on a condition. Conditions on params and inlined env vars are decided before headings, TOC, search and Markdown.
- The `define` option of Remark Show sets the values resolved at build time, like Vite's `define`, also per page.
- Custom sources give a dynamic file `dataAt()`, and `getStaticParams()` lists its params from any storage.

## @fumadocs/astro@0.2.1

### `components` of `<Content />` on Astro

- The `components` of `<Content />` render like in Astro MDX, `.astro` components included, so `createRelativeLink()` resolves relative links.

## @fumadocs/astro@0.2.0

### Moved the managed setup to `@fumapress/astro`

- Refactored: `@fumadocs/astro` is the integration for your own routes again.
- `src/fumadocs.config.ts`, `@fumadocs/astro/config`, `@fumadocs/astro/plugins/*`, `HomeLayout.astro` and `ReactContent.astro` moved to `@fumapress/astro`.
- Removed the `layout` and `page` options, use `ui.renderPage` of `@fumapress/astro`.
- See `@fumapress/astro` for the plugins of the managed setup.
- Added the `lastModified` collection option: `page.data.lastModified` is the date of the page's last commit.
- `toFumadocsSource()` accepts `baseDir` as its third argument.

## @fumadocs/astro@0.1.2

### Managed setup

- With `src/fumadocs.config.ts`, Fumadocs creates the routes of docs pages, search, `llms.txt` and the 404 page, and renders the layout.
- Customize the UI with the `layout` and `page` options, your own React modules; `css` loads your stylesheet.
- Replace the search engine with `useSearch()` or the dialog with `SearchDialog`, exported from the `layout` module.
- Add `takumiPlugin()` for OG images and `openapiPlugin()` for OpenAPI pages.
- Add `HomeLayout.astro` for your own pages.
- Support `includeProcessedMarkdown: { output: 'function' }`: MDX components define their Markdown form with `asMarkdown()`.

## @fumadocs/astro@0.1.1

### Official Astro support

- New `@fumadocs/astro` integration, running the Markdown features of Fumadocs on the Sätteri processor of Astro. It adds the React and MDX integrations unless they are configured.
- MDX content renders as one React island with the `components` of its collection, Fumadocs UI components work in full. Without them, it renders as Astro MDX.
- The `wrapper` component receives the props of `<Content />`, for providers like i18n.
- Islands with `transition:persist` keep their state on navigation, the content of the new page moves into them.
- The `collections` option defines the content directories of Fumadocs, each can override the options of the integration. `pageLoader()` and `metaLoader()` load them by name into Astro content collections with the schemas of Fumadocs, and `toFumadocsSource()` creates the source of Fumadocs. Its pages load their content with `page.data.load()`, like other content sources.
- The Astro template uses `@fumadocs/astro`.

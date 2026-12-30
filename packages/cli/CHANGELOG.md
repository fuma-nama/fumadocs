## @fumadocs/cli@1.12.3

### Let your AI agent set up docs with `fumadocs agent`

- Ask your agent to run `npx @fumadocs/cli agent`. It prints one guide, from an empty folder to finished docs.
- Sub commands like `fumadocs agent write` are removed.
- The `@fumadocs/cli/agent` export is removed.

### Import styles before other rules in `fumadocs init`

The docs were unstyled in an app whose global CSS file has rules of its own.

## @fumadocs/cli@1.12.2

### Shorter hints in `fumadocs agent`

- The hints are on what is left to do, like a page that `meta.json` lists without its file. The rules on style are in the guide to write pages.
- The project facts name no files that a site may not have.

### Print the guides from your own CLI

For frameworks on top of Fumadocs, `@fumadocs/cli/agent` has the guides to plan and write pages, and the hints.

## @fumadocs/cli@1.12.1

### Load the content of Astro sites with Factory again

- Astro 7.5.2 moved a generated file, so `factory check` failed with "Unexpected error while rendering". Update `@fumadocs/astro` and replace `factory.vite.ts` with `export { default } from '@fumadocs/astro/vite'`.

### Simpler AI chat route for Factory Cloud

`fumadocs feature ai --provider factory` passes `source` to the chat, instead of a search and a reader for your pages.

### Add more features to sites without a `source` loader

`type-table`, `twoslash` and `home` only need your collections and Fumadocs UI now, so they work with Fumapress.

## @fumadocs/cli@1.12.0

### Factory Cloud as a provider of the AI chat

- Add an AI chat that uses the model of Factory Cloud with `feature ai --provider factory`, or with `--ai-chat factory` in new apps.

### Link to the new location of the Factory docs

- The docs of Factory are now at `https://fumadocs.dev/docs/integrations/factory`.

### Start jobs from the Factory workflow

- The workflow of `feature factory` has a `job` input, which starts a job of `factory.config.ts`.

## @fumadocs/cli@1.11.1

### Render inline code in the headings of the `studio` home page

- Headings and link titles show code in backticks as code, like descriptions.
- Long code wraps on small screens.
- The design guide for agents keeps logos with gradients visible in the docs layout.

## @fumadocs/cli@1.11.0

### Upgrade across major versions with a guide

- Upgrades to a new major version of Fumadocs follow its [migration guide](https://fumadocs.dev/docs/upgrade) instead of the release notes.
- The agent keeps more of what it has read during a large upgrade.

### Screenshots from your running app

- Added `fumadocs feature screenshots`: take the screenshots in your docs with Playwright, in light and dark mode.

### Add a `studio` template to `feature home`

- A full landing page with a large product screenshot, live demo or code example, and sections with graphics.
- The page takes its color from the primary color of your theme.

```bash
npx @fumadocs/cli feature home --template studio
```

### Structure pages with the write guide

- The `agent write` guide now covers the order of sections, their hierarchy and their headings.
- It tells agents to show options, files and commands as code instead of describing them.

### Print the Markdown syntax in the write guide

- `agent write` ends with the Markdown page of the docs, and has a table for picking the right syntax.
- The guides choose from the color schemes, layouts and templates of Fumadocs, and ask to confirm facts in the code.

### Set up type tables and Twoslash without a cache

- `feature type-table` and `feature twoslash` no longer add a cache, which kept outdated types after an imported file changed.

### Describe the home page to search engines

- `feature home` says how to set the title and description of the home page.

### Compose the first screen of the `studio` home page for the product

- A live demo stands beside the text, a wide screenshot under it, and code under the large name of the product.
- The walls behind the graphics take the brand color.

### Connect the home page in `feature home`

- The stylesheet of the art style is imported in your global CSS file.
- On new Next.js sites, the command also replaces the home page and removes the default font.

## @fumadocs/cli@1.10.7

### Work on pull requests with Factory

- Comment `@fumadocs` on any pull request to update or review its docs.
- Ask for changes in a review, with one run for all of its comments.
- Get suggestions on pull requests from forks.
- Ask about closed issues and merged pull requests.
- Let Factory resolve the merge conflicts of its pull requests.
- Push to a pull request while Factory works on it.
- Comment on a line to only ask the docs site of that file, in a repository with several.

### Set up Factory on more sites

- Build the workspace packages that your site imports before a run.
- Detect the package manager from the closest lockfile, including Yarn 2 and later.

### Treat Fumapress sites as Waku or Astro apps

- Use the [plugins of Fumapress](https://press.fumadocs.dev/docs/plugins) for features, the CLI no longer refuses to add its own.

## @fumadocs/cli@1.10.6

### Several docs sites in one repository

- Factory works in monorepos with several docs sites: each one gets its own runs and pull requests, with its folder in the branch name and the title.
- A docs site ignores changes in the folders of other docs sites, and the agent can't edit them.
- A comment on a pull request of Factory only runs the agent of its docs site.
- `fumadocs feature factory` finds the module of your loader, like `loaders/source.ts`, instead of assuming `lib/source.ts`.
- The workflow of `fumadocs feature factory` runs the agent for every folder with `factory.config.ts`, so all docs sites of a monorepo share it.

## @fumadocs/cli@1.10.5

### Fumadocs Factory

- An AI agent that updates your docs when the code changes, and opens pull requests for you to review. See the [docs](https://fumadocs.dev/docs/cli/factory).
- Set it up in GitHub Actions with `npx @fumadocs/cli feature factory`, using any model of AI Gateway.
- It loads all pages of your `loader()` after its edits to find mistakes.
- `run --init` lets it finish the setup for your project.
- Ask for docs by labeling an issue with `docs`, or by mentioning `@fumadocs` in a comment.
- Get the Fumadocs packages upgraded every week, with the migrations of your code.
- Keep docs up to date with code in other repositories.
- Update the docs of your current branch with `npx --no @fumadocs/factory run --since main`.
- Use it without an API key or a workflow on [Fumadocs Factory Cloud](https://fumadocs.dev/docs/cli/factory/cloud).

## @fumadocs/cli@1.10.4

### Fumadocs 17 support

- Install `fumadocs-ui` on Base UI.
- Detect the Radix UI version from its `npm:@fumadocs/radix-ui` alias.

## @fumadocs/cli@1.10.3

### Shorter agent guides

- `agent` guides no longer repeat each other, and the write guide warns against a heading that repeats the page title.
- `agent` hints on a heading that names code in plain text, like `## beforeRequest`, and on "edit on GitHub" links to a repository that the site is not in.

## @fumadocs/cli@1.10.2

### Guides for AI agents

- `fumadocs agent` prints guides for AI agents to plan and write the pages, apply the brand of a product, and configure features.
- It reads the project and prints hints on common mistakes, like a page that `meta.json` hides from the sidebar.
- `fumadocs feature home` adds a designed home page in an art style (Minimal, Y2K, Plotter), with typefaces to match.
- `fumadocs feature type-table` and `fumadocs feature twoslash` set up generated type tables and Twoslash.

### `docsClient` in templates

- React Router and TanStack Start templates export `docsClient` from `lib/source.ts` for client code, and keep the collection private.

## @fumadocs/cli@1.10.1

### Install integration components by name

- `fumadocs add` installs components of other registries as `<registry>/<name>`, like `openapi/page` in the docs.
- The component list of `fumadocs add` covers every registry, including AsyncAPI, GraphQL and Story, under those names.
- An unknown component name is reported with the available ones.

### `client()` of Macro API collections

- Client code renders pages from `docs.client()`, which only loads their compiled content.
- Refactored collections in client code to import the content of pages only: read frontmatter and meta files on the server.
- Deprecated `preload()` and `body` on the entries of a collection, in favour of `client()`.
- Fixed the `node:fs/promises` warning of Vite when client code imports a collection.
- React Router and TanStack Start templates use `docs.client()`.

## @fumadocs/cli@1.10.0

### Lighter React Router and TanStack Start templates

- Templates load the not-found page on demand.
- TanStack Start templates load the page tree once in a `docs/route.tsx` layout route, instead of with every page navigation.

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

## @fumadocs/cli@1.9.4

### WebMCP tools

- Add a `list_pages` tool to the `webmcp` feature, which lists the Markdown files of pages for `read_page`.
- Mark the read-only tools with `readOnlyHint` and give every tool a title.

### Orama Cloud `locale` option

- Deprecated the `locale` option of the Orama Cloud search clients, it never had an effect. Each locale has its own index, search it with `params.datasources`.
- The Orama Cloud search dialog from `@fumadocs/cli` no longer passes `locale`.

## @fumadocs/cli@1.9.3

### Agent tools and i18n fixes

- MCP `get_page` accepts the `.md` paths linked by `llms.txt`.
- `defineI18n()` output can be passed from Server Components to client components again.
- `zhCN()` and other language presets translate the 404 page and mobile menu label of Radix UI layouts.
- CLI: the MCP route builds its search index once, not on every search.
- CLI: the WebMCP `read_page` tool reads search results with a heading hash, and Strict Mode no longer logs unhandled `AbortError`s.

## @fumadocs/cli@1.9.2

### Sections of `llms()` from the page tree

- Sections of `llms()` are page tree folders instead of URL directories, and root folders are sections by default.
- In `llms.txt`, the line of a section's folder links to the `llms-full.txt` of the section.
- The `section` option chooses the sections, and can collapse a section into one link to its own `llms.txt`.
- The CLI serves the `llms.txt` of collapsed sections on every framework.
- The `AGENTS.md` of new projects links the Customize UI guide and the theme docs.

## @fumadocs/cli@1.9.1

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

### Files for agents in every framework

- `fumadocs feature llms` serves the files of `docsLlms.serve()` on every framework: `llms.txt`, `llms-full.txt`, the `llms-full.txt` of each section and `<page>.md`.
- Page Markdown moves from `/llms.mdx/docs/<page>/content.md` to `<page>.md`, and to `/llms.mdx/<page>.md` on React Router, Waku and Next.js static export.
- React Router and Waku serve the Markdown of a docs page to requests that prefer `text/markdown`.
- The CLI no longer generates `getPageMarkdownUrl()`: the Markdown URL of a page is `${page.url}.md`, with the `/llms.mdx` prefix on those setups.
- The Astro template serves the files from one endpoint.

## @fumadocs/cli@1.9.0

### Parse with Babel

- The CLI parses code with Babel instead of Yuku, so it installs no native binding. `@fumadocs/cli` installs at 1.4 MB, and `create-fumadocs-app` at 2.3 MB.
- Requires Node.js 22.18 or later.

## @fumadocs/cli@1.8.4

### Smaller installs

- Reduced the install size of `@fumadocs/cli` from 17 MB to 2.2 MB, and of `create-fumadocs-app` from 18 MB to 3.2 MB.

## @fumadocs/cli@1.8.3

### ESLint on TypeScript 7

- The ESLint linter installs TypeScript 6 next to TypeScript 7, so `eslint` runs on TypeScript 7 projects.

## @fumadocs/cli@1.8.2

### Keep MCP routes from holding serverless functions open

- The generated MCP route no longer lets clients open a stream that lasts until the function times out.

## @fumadocs/cli@1.8.1

### Fumapress sites

- The CLI recognizes Fumapress sites by `press.config`. `add` and `customize` install UI as usual, and what Fumapress provides by plugins is refused.
- `fumadocs feature` says why a feature is unavailable on your project before asking you to set up what it requires.

## @fumadocs/cli@1.8.0

### Astro with your own routes

- Refactored: set up Astro with your own routes, layout and provider again, the managed setup moved to `@fumapress/astro`.
- On Astro, `og`, `llms`, `search`, `feedback` and `customise` write to your routes and components instead of `src/fumadocs.config.ts`.
- On Astro, `llms` serves the Markdown of pages at `<page>.md`, `/docs/index.md` for the root page.
- On Astro, routes that need a server (`mcp`, `epub`, server search) render on request with `output: 'static'` too.
- On Astro, generated and template routes build pages whose file names need URI encoding, like spaces.
- Removed the managed setup helpers: `ensureAstroOption` of `@fumadocs/cli/codemod`, `requiresManaged`, `requiresManagedMarkdown`, `addAstroPlugin`, `astroModule`, `astroModuleFile` and `addDocsLlms` of the features.

### Base UI installs

- Installed components import Base UI as `fumadocs-ui`, without adding a second `@fumadocs/base-ui` dependency.

## @fumadocs/cli@1.7.7

### Managed setup of Astro

- Set up Astro with the managed setup of `@fumadocs/astro`, without routes, layouts or providers in your app.
- On Astro, `og`, `llms`, `search`, `feedback` and `customise` extend `src/fumadocs.config.ts` and the `layout` and `page` modules.

## @fumadocs/cli@1.7.6

### Search sync on Vercel

- The Next.js sync script of `feature search` finds `static.json` when Next.js builds with an adapter, like on Vercel.

### Astro support

- `init`, `feature docs`, `og`, `llms`, `search`, `webmcp` and `feedback` support Astro projects, including `init --i18n`.
- `mcp` and `epub` support Astro projects with `output: 'server'`, `export epub --framework astro` fetches from the running server.
- `og`, `llms` and `search` follow the i18n routes of Astro projects.
- `ai` refuses Astro projects.

### Fixes

- `init --i18n` names the languages of the language switch, and translates the UI of `cn` with `@fumadocs/language`.
- Properties added to an empty config object, like `defineConfig({})`, go on their own lines.
- With `hideLocale: 'default-locale'`, `baseOptions()` links the home of the default language to `/`.

## @fumadocs/cli@1.7.5

### OG images in every template

- The TanStack Start, TanStack Start SPA and React Router SPA templates generate OG images of docs pages with Takumi.
- `--og-image next-og` warns on templates other than Next.js, instead of being ignored silently.
- The `og` feature tells you how to prerender the images in SPA mode.

## @fumadocs/cli@1.7.4

### Search hooks for each provider

`fumadocs-core/search/client` exports a hook for each search client, like `useFetchSearch()`. They return the props of `<SearchDialog />`:

```tsx
const search = useFetchSearch({ locale });

<SearchDialog {...search} {...props}>
  <SearchDialogList />
</SearchDialog>;
```

`data` is the last successful search, its `items` have their content parsed into `hastContent`. `error` is set when the last search failed.

- `experimental_useSearch()` creates a search hook from a memoized search function.
- `useDocsSearch()` is deprecated.
- `useFlexsearchStatic()` and `useOramaCloudLegacySearch()` are exported from the paths of their clients.
- `<SearchDialogList />` shows `defaultItems` without results.
- `useSearchList()` is removed, `useSearch()` returns `getActive()`, `setActive()` and `subscribeActive()` for the active item.
- `<SearchDialogListItem />` renders a `div` instead of a `button`, table rows render their cells only.
- `renderMarkdown` of `<SearchDialogListItem />` renders `content` instead of `hastContent`. Without it, the string content of custom items is shown as text.
- The templates of Fumadocs CLI and Create Fumadocs App use the new hooks.

### Sync Mixedbread stores with `sync()`

- `sync()` and `toDocuments()` from `fumadocs-core/search/mixedbread` upload a file for each page, whose chunks are its title, headings and paragraphs. Results link to their headings and render tables like other search integrations.
- Stores synced with `mxbai store sync` need a re-sync, the frontmatter of pages is no longer read.
- Tag filters match the tags of pages, `locale` filters results by language, and the `limit` of requests can only lower `topK`.
- The Mixedbread template of Fumadocs CLI syncs a pre-rendered `static.json` with `sync()`, debounces searches by 300 ms, and reads the API key from `MXBAI_API_KEY`.

## @fumadocs/cli@1.7.3

### New package: `@fumadocs/ai-chat`

The Ask AI chat for AI SDK: pass the result of `useChat()` to `AIChatProvider`, then render `AIChatPanel` in the `aiChat` option of docs layouts. Questions rest at the top while answers stream below, and Markdown is rendered block by block, so unclosed syntax never shows.

The `ai/*` components of the CLI install its source along with the integration, and the generated layout uses `AIChat`, `AIChatPanel`, `AIChatTrigger` and `useAIChat`.

## @fumadocs/cli@1.7.2

### Place AI chat in layouts

Docs, Notebook, and Glass layouts accept an `aiChat` option, pass your chat as `aiChat.panel` and the layout places it beside the page on wide viewports, and floats it over the page on smaller ones.

Your chat component no longer needs layout-specific positioning, like targeting `#nd-docs-layout` or overriding `--fd-right-width`.

The `ai` feature of Fumadocs CLI now renders your docs layout from a client component at `ai/layout.tsx` in your components directory, which passes the installed chat to `aiChat`. It supports Docs, Notebook, Glass, and Spacious layouts, and only adds a floating trigger to the layouts without their own.

### Introduce Spacious Layout

A less compact version of Docs Layout, the page sits in an inset panel beside the sidebar, with page-level actions at the top of the panel.

- Use it from `fumadocs-ui/layouts/spacious` and `fumadocs-ui/layouts/spacious/page`, and import the styles from `fumadocs-ui/css/generated/spacious.css`.
- Pass `aiChat.panel` to render your AI chat in the layout, docked beside the page on wide screens and floating over it on smaller ones.
- Customize it with `npx @fumadocs/cli customize`, only available for Base UI.

The Chinese presets of `@fumadocs/language` include translations for its new strings.

## @fumadocs/cli@1.7.1

### Meilisearch integration

Search your docs with [Meilisearch](https://www.meilisearch.com), self-hosted or on Meilisearch Cloud.

- `toDocuments()` and `sync()` from `fumadocs-core/search/meilisearch` export your pages and replace the documents of an index, old documents stay searchable until the new ones are indexed.
- `meilisearchClient()` from `fumadocs-core/search/client/meilisearch` searches from the browser with `useDocsSearch()`, filtered by tag and locale.

```tsx
const client = new Meilisearch({ host, apiKey: searchKey });

useDocsSearch({
  client: meilisearchClient({ client, indexName: 'docs', locale }),
});
```

Set it up with `npx @fumadocs/cli feature search --provider meilisearch`, or choose it in `create-fumadocs-app`.

Fix [#3627](https://github.com/fuma-nama/fumadocs/issues/3627)

### Simpler search sync setup

- `feature search` writes the path of the pre-rendered `static.json` into `scripts/sync-content.ts`, and the `build` script runs it without arguments.
- On TanStack Start, the path follows the Nitro output: `.output/public`, `.vercel/output/static` with the `vercel` preset, or `dist/client` without Nitro.
- Typesense documents are built in the `static.json` route, without a separate `lib/export-search-indexes.ts`.

## @fumadocs/cli@1.7.0

### New registry format

The CLI is upgraded to Fuma CLI 0.3, the registry is now a manifest with the raw files instead of one JSON per component.

- Installing fetches every needed file in parallel, and no longer parses the installed files to link their imports.
- Layouts are imported from `fumadocs-ui` unless you have installed them, without a Fumadocs-specific plugin.

Older versions of the CLI cannot read the new registry, upgrade to install components.

### Moved files

Some components are installed to a location that follows their source, update your imports if you install them again:

| Before                                                                          | Now                                             |
| ------------------------------------------------------------------------------- | ----------------------------------------------- |
| `components/sanity/<name>.tsx`                                                  | `components/sanity/<name>.component.tsx`        |
| `components/docs-sidebar/tabs-dropdown.tsx`                                     | `components/docs-sidebar/tabs/dropdown.tsx`     |
| `components/openapi/playground/{result-display,server-select,oauth-dialog}.tsx` | `components/openapi/playground/components/*`    |
| `components/graphql/playground/code-editor.tsx`                                 | `components/graphql/components/code-editor.tsx` |

### Names of layout slots

Slots are named after their path, like `layouts/docs/slots/sidebar` instead of `slots/docs/sidebar`. `fumadocs customise` is unchanged.

## @fumadocs/cli@1.6.2

### Shorter names for integration components

The components of integrations dropped their `fumadocs/` prefix:

```npm
npx @fumadocs/cli add openapi/page
```

| Before                | Now          |
| --------------------- | ------------ |
| `fumadocs/openapi/*`  | `openapi/*`  |
| `fumadocs/asyncapi/*` | `asyncapi/*` |
| `fumadocs/graphql/*`  | `graphql/*`  |
| `fumadocs/story/*`    | `story/*`    |
| `fumadocs/sanity/*`   | `sanity/*`   |
| `fumadocs/api-docs/*` | `api-docs/*` |

The old names are gone, update the commands in your scripts. `fumadocs/base-ui` and `fumadocs/radix-ui` are unchanged, the CLI resolves them from your configured `uiLibrary`.

## @fumadocs/cli@1.6.1

### Reuse your Shadcn UI components

On projects with a `components.json`, the CLI leaves the `button`, `popover` and `collapsible` of your `ui` directory as they are and imports them from installed components, they share the API of Shadcn UI. `cn` is imported from your `utils` alias instead of a new `lib/cn.ts`, configurable in `cli.json`:

```json
{
  "aliases": {
    "utils": "./lib/utils"
  }
}
```

Fumadocs' copies are only installed when you don't have them yet. The `tabs` and `accordion` primitives are Fumadocs specific, they are installed next to their components instead of the `ui` directory.

- `customize` updates the imports of your route files to the installed layouts.
- `feature ai` and `feature feedback` install the primitives of your configured `uiLibrary`, they always used the Radix UI ones before.

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## @fumadocs/cli@1.6.0

### `init` and `feature` commands

The CLI now configures Fumadocs on an existing app and adds features to it, beyond installing UI components. Supported on Next.js, React Router, TanStack Start and Waku.

```bash
npx @fumadocs/cli init
npx @fumadocs/cli feature llms
```

`init` adds the docs pages in a dedicated route group (e.g. `app/(docs)`) with their own provider, layout and search route, so your existing setup stays untouched: it only registers the Fumadocs MDX plugin in your bundler config, imports the styles into your global CSS and adds `suppressHydrationWarning` to `<html>`. Pass `--i18n` to set up internationalization with locale-prefixed routes.

`feature <id>` installs the components and routes of a feature and wires them into your app: `ai` (Ask AI dialog), `llms` (`llms.txt`, `llms-full.txt` and per-page Markdown, with the `/docs/*.md` rewrite on Next.js), `mcp`, `webmcp` (experimental), `og`, `search` (Orama Cloud, Algolia, Typesense, Mixedbread), `feedback`, `epub` and `lint`. Features follow your setup: the `baseUrl` of your docs, `src/` directory, i18n, static export and SPA modes, Fumadocs MDX with the macro API or `source.config.ts`. Route URLs are read from the constants of `lib/shared.ts` (`docsRoute`, `docsContentRoute`, `docsImageRoute`), and route features add URL helpers like `getPageMarkdownUrl(page)` to `lib/source.ts`.

Every command takes `-y` to skip prompts and `--no-install` to only write dependencies to `package.json`.

Components are installed at the directories of your shadcn `components.json` by default, so the same component isn't duplicated in two places. `export epub` no longer scaffolds the export route, run `feature epub` instead.

### CLIs on `cac`

The CLIs are now built on [cac](https://github.com/cacjs/cac).

## @fumadocs/cli@1.5.0

### Add API Playground & Schema UI components

Install the UI of API integrations into your codebase:

```npm
npx @fumadocs/cli add fumadocs/openapi/playground
npx @fumadocs/cli add fumadocs/api-docs/schema
```

## @fumadocs/cli@1.4.1

### Add Astro framework support

Add Astro as a supported framework with React islands, including framework providers, an example app, create-app template support, search integration, OG image generation, and documentation.

## @fumadocs/cli@1.4.0

### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

# fumadocs

## 1.3.10

### Patch Changes

- 2d22086: Improve for Sanity registry

## 1.3.9

### Patch Changes

- af7ee2d: fix layout preserve plugin

## 1.3.8

### Patch Changes

- 71c15fd: fix base dir detection for React Router

## 1.3.7

### Patch Changes

- 2d8f596: fix `npm pack` skipping nested `node_modules`

## 1.3.6

### Patch Changes

- 690ddb9: bundle more deps

## 1.3.5

### Patch Changes

- 7c59264: Adopt Fuma CLI

## 1.3.4

### Patch Changes

- 1a84b96: hotfix cwd for default config

## 1.3.3

### Patch Changes

- 3ff78c9: Support framework-agnostic route handler

## 1.3.2

### Patch Changes

- 823d880: Support slot in customize command

## 1.3.1

### Patch Changes

- e201942: support layout type

## 1.3.0

### Minor Changes

- 0ddaa8a: Preserve layout imports for slots

## 1.2.6

### Patch Changes

- 42e17a4: Support `cwd` in installer
- b2191f5: Expose installer

## 1.2.5

### Patch Changes

- 5453502: use Shiki.js v4

## 1.2.4

### Patch Changes

- c22f6ee: bump tsdown
- 4c570ce: add Flux layout to customize option

## 1.2.3

### Patch Changes

- 65ff886: Improve CLI interactive experience

## 1.2.2

### Patch Changes

- 6039041: Migrate to oxc for AST manipulation

## 1.2.1

### Patch Changes

- b16a32f: Switch to tsdown for bundling

## 1.2.0

### Minor Changes

- 389e68b: Fumadocs UI 16.3

## 1.1.0

### Minor Changes

- 897fdef: Update `customize` command to support Fumadocs UI 16.2.0

## 1.0.3

### Patch Changes

- 5210f18: Support Fumadocs 16 in `peerDependencies`.

## 1.0.2

### Patch Changes

- a3a14e7: Bump deps

## 1.0.1

### Patch Changes

- c9c27fe: Support Shadcn CLI v3

## 1.0.0

### Major Changes

- 3f6e948: Redesign installer & fumadocs registry schema

## 0.2.1

### Patch Changes

- 1b7bc4b: Add `@types/react` to optional peer dependency to avoid version conflict in monorepos

## 0.2.0

### Minor Changes

- ba35933: Support dynamic import transformation

### Patch Changes

- 1d07c67: Replace `execa` with `tinyexec` & removed unused devDeps
- ba35933: Improve dep install UI

## 0.1.1

### Patch Changes

- 482f728: add home layout to customize option

## 0.1.0

### Minor Changes

- 72a3e8c: Add customize command

## 0.0.8

### Patch Changes

- 4be74f6: Improve CLI

## 0.0.7

### Patch Changes

- a16bb23: Improve instructions in i18n plugin

## 0.0.6

### Patch Changes

- 969da26: Improve i18n api

## 0.0.5

### Patch Changes

- c8d9b08: support Next.js 15 i18n auto-config

## 0.0.4

### Patch Changes

- b254ec2: Fix Windows path problems

## 0.0.3

### Patch Changes

- 821e4a0: Fix src folder compatibility of plugins

## 0.0.2

### Patch Changes

- 9d37020: Change name of the package to avoid npm errors

## 0.0.1

### Patch Changes

- 75af7bc: Fix bin directive on index file

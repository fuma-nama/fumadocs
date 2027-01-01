## @fumadocs/notion@0.3.8

### Fix links to Notion pages

- Links in text to other Notion pages open the page in Notion, instead of a path of your site that doesn't exist.

## @fumadocs/notion@0.3.7

### Fix slugs generated from non-Latin titles

- Pages titled in languages such as Japanese, Korean, Hindi, Thai or Russian keep every letter in their URL: `ガイド` was `/カイト`, and pages named `バス` and `パス` had the same path. The URLs of these pages change unless they have a `Slug` in Notion.

## @fumadocs/notion@0.3.6

### Fix Notion pages in server components

- `NotionRenderer` no longer fails with "createContext is not a function" on frameworks with React Server Components.

## @fumadocs/notion@0.3.5

### Highlighter for AI chat and Notion

- `AIChatProvider` takes a `highlighter` for the code blocks of answers, and requires Fumadocs 17.
- `highlightCode` of `NotionRenderer` accepts a highlighter, like `createShikiHighlighter()`.
- `@fumadocs/notion` needs `fumadocs-ui` 16.17.8 or later.

## @fumadocs/notion@0.3.4

### Bundled icons

- The UI packages and integrations ship the Lucide icons they use, so `lucide-react` is no longer a dependency. Add it to your app if you import it.
- A `<LucideProvider>` in the app no longer changes the icons of Fumadocs.

## @fumadocs/notion@0.3.3

### Focus indicators in forced colors mode

- Focus indicators stay visible in Windows High Contrast and other forced colors modes.

## @fumadocs/notion@0.3.2

### Fix `baseDir` with the `dir` parser

- A source with `baseDir` keeps its languages with `parser: 'dir'`.

## @fumadocs/notion@0.3.1

### Components per page in press plugins

- The press plugins of Fumadocs MDX, Obsidian, Notion and Sanity accept `components` as a function of the page, typed by the pages of the site.

## @fumadocs/notion@0.3.0

### Framework plugins

- Added `fumadocs-core/framework/plugin`: the plugin API for integrations to add routes and page content to frameworks.
- Integrations export their plugin as the default export of `/press`: `openapiPlugin()`, `asyncapiPlugin()`, `graphqlPlugin()`, `notionPlugin()`, `obsidianPlugin()` and `sanityPlugin()`.
- The pages of `staticSource()` and `dynamicSource()` of OpenAPI, AsyncAPI and GraphQL have `full: true` in their page data, like generated files.

### Deprecated `@fumadocs/notion/client`

- Deprecated `@fumadocs/notion/client`: `NotionRenderer` hydrates its components through `'use client'`, they need no registration.

## @fumadocs/notion@0.2.4

### Safer file proxy and links

- `createNotionFileHandler()` caches each file once for all forms of its IDs (case, dashes).
- `//host` and `/\host` links and embeds are treated as other hosts, not paths of the site.

## @fumadocs/notion@0.2.3

### Replace `cnfast` with `cn`

Internal refactor only.

## @fumadocs/notion@0.2.2

### Simplify cache

## @fumadocs/notion@0.2.1

### Remember verified file URLs in the Notion file handler

Every asset request cost between 2 and 34 Notion API calls, so a page with a handful of images tripped the rate limit with two concurrent visitors. The handler now remembers a verified signed URL per block until shortly before Notion's `expiry_time`.

### Do not cache rejected promises

The dynamic loader's `files()`, Notion's page `load()`, `createFromSource`'s index build, and Shiki factory init retry on the next call after a transient failure, instead of returning the same rejection forever.

## @fumadocs/notion@0.2.0

### Support Notion integration

Use Notion as content source.

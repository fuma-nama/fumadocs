## @fumadocs/ai-chat@0.2.2

### Send the language of the reader

The page of a question that `AIChatProvider` sends to your chat route includes its `locale`.

## @fumadocs/ai-chat@0.2.1

### Show the number of search results only when it's known

- `<AIChatSearch />` without an `output` no longer shows "0 results".

## @fumadocs/ai-chat@0.2.0

### Highlighter for AI chat and Notion

- `AIChatProvider` takes a `highlighter` for the code blocks of answers, and requires Fumadocs 17.
- `highlightCode` of `NotionRenderer` accepts a highlighter, like `createShikiHighlighter()`.
- `@fumadocs/notion` needs `fumadocs-ui` 16.17.8 or later.

## @fumadocs/ai-chat@0.1.6

### AI chat answers

- The Markdown renderer for answers loads with the first message, instead of with every page.
- Code blocks in answers are highlighted with `@pierre/highlights` instead of Shiki.
- Requires `fumadocs-ui` 16.17.8 or later.

### Bundled icons

- The UI packages and integrations ship the Lucide icons they use, so `lucide-react` is no longer a dependency. Add it to your app if you import it.
- A `<LucideProvider>` in the app no longer changes the icons of Fumadocs.

## @fumadocs/ai-chat@0.1.5

### Work where storage is blocked

- Tabs with `groupId`, `Banner` with `id` and the AI chat draft no longer throw where `localStorage` and `sessionStorage` are blocked.

## @fumadocs/ai-chat@0.1.4

### Focus indicators in forced colors mode

- Focus indicators stay visible in Windows High Contrast and other forced colors modes.

## @fumadocs/ai-chat@0.1.3

### Accessible Ask AI button

- The Ask AI button announces whether the chat is open.

## @fumadocs/ai-chat@0.1.2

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

## @fumadocs/ai-chat@0.1.1

### Use `prose-sm` and `prose-xs` for small prose

Small prose in TOC items, type tables, API descriptions and AI chat scales its code and headings with the text.

## @fumadocs/ai-chat@0.1.0

### New package: `@fumadocs/ai-chat`

The Ask AI chat for AI SDK: pass the result of `useChat()` to `AIChatProvider`, then render `AIChatPanel` in the `aiChat` option of docs layouts. Questions rest at the top while answers stream below, and Markdown is rendered block by block, so unclosed syntax never shows.

The `ai/*` components of the CLI install its source along with the integration, and the generated layout uses `AIChat`, `AIChatPanel`, `AIChatTrigger` and `useAIChat`.

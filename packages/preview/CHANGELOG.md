## fumadocs-preview@0.2.9

### Smaller installs

- Templates no longer install `lucide-react`. Install it to use its icons or `lucideIconsPlugin()`.
- React Router and TanStack Start templates no longer install unused devtools.
- Fumadocs UI no longer installs `@ramka/react`.
- `fumadocs-preview` is 1.2 MB smaller.

## fumadocs-preview@0.2.8

### Smaller installs

- `fumadocs-preview` no longer bundles three copies of Shiki's languages and themes, about 30 MB less.
- `fumadocs-preview` no longer depends on `dotenv`.
- `@fumadocs/language` and the content source packages no longer ship source maps.
- `create-fumadocs-app` is 28 KB smaller.

### Faster preview

- `fumadocs-preview` highlights code blocks 5 to 8 times faster with `@pierre/highlights`.

## fumadocs-preview@0.2.7

### Current default AI model

- The AI chat defaults to `anthropic/claude-sonnet-5.5` on OpenRouter, replacing the retired Claude 3.5 Sonnet.

## fumadocs-preview@0.2.6

### Fix blank pages

- Fix pages failing to render with `Missing Router`.

## fumadocs-preview@0.2.5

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

## fumadocs-preview@0.2.4

### AI chat prompt as `instructions`

Pass the AI chat system prompt as `instructions`, replacing the `system` option deprecated in AI SDK 7.

## fumadocs-preview@0.2.3

### Listen on `localhost` by default

- The server listens on `localhost` unless `--host` or `HOST` is set, instead of every network interface.

## fumadocs-preview@0.2.2

### CLIs on `cac`

The CLIs are now built on [cac](https://github.com/cacjs/cac).

## fumadocs-preview@0.2.1

### Replace `cnfast` with `cn`

Internal refactor only.

## fumadocs-preview@0.2.0

### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

## fumadocs-preview@0.1.5

### Migrate to `cnfast`

Drop `tailwind-merge`.

# fumadocs-preview

## 0.1.4

### Patch Changes

- 6dc8812: Use Waku beta 2

## 0.1.3

### Patch Changes

- 783c048: Fix invalid content type in `/img` endpoint
  - fumadocs-ui@16.9.3

## 0.1.2

### Patch Changes

- 8a4e1d1: Support file-system checks

## 0.1.1

### Patch Changes

- 2569154: Pre-generate Vite config to prevent CJS compat issues
  - fumadocs-ui@16.8.10

## 0.1.37

### Patch Changes

- Updated dependencies [b494c8d]
- Updated dependencies [03626ba]
  - fumadocs-ui@16.8.8
  - fumadocs-core@16.8.8

## 0.1.36

### Patch Changes

- Updated dependencies [34f37f3]
  - fumadocs-ui@16.8.7
  - fumadocs-core@16.8.7

## 0.1.35

### Patch Changes

- Updated dependencies [1aa48d0]
  - fumadocs-ui@16.8.6
  - fumadocs-core@16.8.6

## 0.1.34

### Patch Changes

- Updated dependencies [79d3209]
  - fumadocs-core@16.8.5
  - fumadocs-ui@16.8.5

## 0.1.33

### Patch Changes

- Updated dependencies [61b15e9]
- Updated dependencies [1a5433c]
- Updated dependencies [b5ff03b]
  - fumadocs-core@16.8.4
  - fumadocs-ui@16.8.4

## 0.1.32

### Patch Changes

- Updated dependencies [8082ef6]
- Updated dependencies [8082ef6]
- Updated dependencies [8082ef6]
  - fumadocs-ui@16.8.3
  - fumadocs-core@16.8.3

## 0.1.31

### Patch Changes

- Updated dependencies [0e8405a]
  - fumadocs-ui@16.8.2
  - fumadocs-core@16.8.2

## 0.1.30

### Patch Changes

- Updated dependencies [3ae8809]
  - fumadocs-ui@16.8.1
  - fumadocs-core@16.8.1

## 0.1.29

### Patch Changes

- a744f9f: Support frontmatter parsing at core-level

## 0.1.28

### Patch Changes

- Updated dependencies [f2c6e59]
- Updated dependencies [9cf33e9]
- Updated dependencies [9cf33e9]
  - fumadocs-ui@16.7.16
  - fumadocs-core@16.7.16

## 0.1.27

### Patch Changes

- Updated dependencies [e1567e2]
- Updated dependencies [9a200c8]
- Updated dependencies [c731a92]
- Updated dependencies [ccad791]
- Updated dependencies [a4189ce]
  - fumadocs-core@16.7.15
  - fumadocs-ui@16.7.15

## 0.1.26

### Patch Changes

- Updated dependencies [2d8f596]
  - fumadocs-ui@16.7.14
  - fumadocs-core@16.7.14

## 0.1.25

### Patch Changes

- 690ddb9: bundle more deps
- Updated dependencies [690ddb9]
  - fumadocs-ui@16.7.13
  - fumadocs-core@16.7.13

## 0.1.24

### Patch Changes

- Updated dependencies [a5dcc11]
- Updated dependencies [56f7e5b]
  - fumadocs-ui@16.7.12
  - fumadocs-core@16.7.12

## 0.1.23

### Patch Changes

- Updated dependencies [5524927]
- Updated dependencies [d47c4f1]
  - fumadocs-core@16.7.11
  - fumadocs-ui@16.7.11

## 0.1.22

### Patch Changes

- fumadocs-core@16.7.10
- fumadocs-ui@16.7.10

## 0.1.21

### Patch Changes

- Updated dependencies [f580ef6]
  - fumadocs-ui@16.7.9
  - fumadocs-core@16.7.9

## 0.1.20

### Patch Changes

- Updated dependencies [f7e69a6]
  - fumadocs-ui@16.7.8
  - fumadocs-core@16.7.8

## 0.1.19

### Patch Changes

- Updated dependencies [9eb3c84]
- Updated dependencies [0f39a9f]
- Updated dependencies [0a6507b]
  - fumadocs-ui@16.7.7
  - fumadocs-core@16.7.7

## 0.1.18

### Patch Changes

- Updated dependencies [6849807]
  - fumadocs-ui@16.7.6
  - fumadocs-core@16.7.6

## 0.1.17

### Patch Changes

- Updated dependencies [55479b3]
- Updated dependencies [f9e6367]
  - fumadocs-ui@16.7.5
  - fumadocs-core@16.7.5

## 0.1.16

### Patch Changes

- Updated dependencies [57c83a5]
  - fumadocs-ui@16.7.4
  - fumadocs-core@16.7.4

## 0.1.15

### Patch Changes

- fumadocs-core@16.7.3
- fumadocs-ui@16.7.3

## 0.1.14

### Patch Changes

- Updated dependencies [652c725]
  - fumadocs-ui@16.7.2
  - fumadocs-core@16.7.2

## 0.1.13

### Patch Changes

- Updated dependencies [11b8691]
- Updated dependencies [75b0b94]
  - fumadocs-ui@16.7.1
  - fumadocs-core@16.7.1

## 0.1.12

### Patch Changes

- aa7e96a: Support AI Chat via `OPENROUTER_API_KEY` or custom `ai.createModel` config
- Updated dependencies [8bdee70]
- Updated dependencies [bdffeba]
- Updated dependencies [3d17757]
- Updated dependencies [f45d703]
- Updated dependencies [45aa454]
  - fumadocs-ui@16.7.0
  - fumadocs-core@16.7.0

## 0.1.11

### Patch Changes

- Updated dependencies [c2678c0]
- Updated dependencies [417f07a]
- Updated dependencies [bb07706]
- Updated dependencies [c3a723e]
- Updated dependencies [f065406]
  - fumadocs-core@16.6.17
  - fumadocs-ui@16.6.17

## 0.1.10

### Patch Changes

- Updated dependencies [054da73]
  - fumadocs-core@16.6.16
  - fumadocs-ui@16.6.16

## 0.1.9

### Patch Changes

- Updated dependencies [86d3abb]
  - fumadocs-ui@16.6.15
  - fumadocs-core@16.6.15

## 0.1.8

### Patch Changes

- Updated dependencies [a02048c]
- Updated dependencies [02201df]
- Updated dependencies [8382363]
  - fumadocs-ui@16.6.14
  - fumadocs-core@16.6.14

## 0.1.7

### Patch Changes

- 282320c: batch file reads for perf
- Updated dependencies [2702b28]
  - fumadocs-ui@16.6.13
  - fumadocs-core@16.6.13

## 0.1.6

### Patch Changes

- Updated dependencies [ddb0f81]
  - fumadocs-core@16.6.12
  - fumadocs-ui@16.6.12

## 0.1.5

### Patch Changes

- Updated dependencies [d35f30c]
- Updated dependencies [ae3e742]
- Updated dependencies [269dfb3]
  - fumadocs-core@16.6.11
  - fumadocs-ui@16.6.11

## 0.1.4

### Patch Changes

- 9a5d79f: support passing projects in CLI

## 0.1.3

### Patch Changes

- 5cc497e: fix image path
- Updated dependencies [9b5c2dd]
  - fumadocs-core@16.6.10
  - fumadocs-ui@16.6.10

## 0.1.2

### Patch Changes

- 8ba351d: simplify watcher logic
- f58fa57: implement asset resolution
- b1ce779: Support Mermaid

## 0.1.1

### Patch Changes

- 0379c74: Implement hot-reload & caching layer

## 0.1.0

### Minor Changes

- 0d92619: Redesign & ready for use

### Patch Changes

- Updated dependencies [0aad574]
- Updated dependencies [6a7725b]
- Updated dependencies [4d05c4e]
- Updated dependencies [5f687b6]
- Updated dependencies [7a61fa5]
  - fumadocs-ui@16.6.9
  - fumadocs-core@16.6.9

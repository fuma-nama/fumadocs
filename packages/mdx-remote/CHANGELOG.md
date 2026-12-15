## @fumadocs/mdx-remote@1.5.6

### Fumadocs 17 support

- Support Fumadocs 17 in `peerDependencies`.

## @fumadocs/mdx-remote@1.5.5

### Smaller highlighted code in MDX

- MDX pages compile the tokens of code blocks into HTML, so pages are smaller and build faster: about 45% less build time on a 300-page site.
- The `span` of MDX components no longer applies to tokens, and `code` gets the HTML of a code block instead of children. Set `rehypeCodeOptions: { tokens: 'jsx' }` to keep them.
- `rehypeCode()` of `fumadocs-core` accepts the `tokens` option, and Sätteri uses it instead of its own.
- Deprecated `HighlightCompileOptions` of `@fumadocs/satteri/rehype-code`, use `RehypeCodeFromHighlighterOptions`.

## @fumadocs/mdx-remote@1.5.4

### Smaller installs

- `fumadocs-preview` no longer bundles three copies of Shiki's languages and themes, about 30 MB less.
- `fumadocs-preview` no longer depends on `dotenv`.
- `@fumadocs/language` and the content source packages no longer ship source maps.
- `create-fumadocs-app` is 28 KB smaller.

### Faster preview

- `fumadocs-preview` highlights code blocks 5 to 8 times faster with `@pierre/highlights`.

## @fumadocs/mdx-remote@1.5.3

### `compileFile()` parses frontmatter

- `compileFile()` strips the frontmatter from the content and parses it into `file.data.frontmatter`, unless the file already has it. Content compiled for the client no longer renders its frontmatter.
- `compile()` works when destructured from the compiler.

## @fumadocs/mdx-remote@1.5.2

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## @fumadocs/mdx-remote@1.5.1

### Migrate from `js-yaml` to `yaml`

## @fumadocs/mdx-remote@1.5.0

### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

# @fumadocs/mdx-remote

## 1.4.10

### Patch Changes

- 3e85c69: reduce deps
- Updated dependencies [79d3209]
  - fumadocs-core@16.8.5

## 1.4.9

### Patch Changes

- a744f9f: Support frontmatter parsing at core-level

## 1.4.8

### Patch Changes

- 2d8f596: fix `npm pack` skipping nested `node_modules`
- Updated dependencies [2d8f596]
  - fumadocs-core@16.7.14

## 1.4.7

### Patch Changes

- 690ddb9: bundle more deps
- Updated dependencies [690ddb9]
  - fumadocs-core@16.7.13

## 1.4.6

### Patch Changes

- 5453502: use Shiki.js v4
- Updated dependencies [5453502]
  - fumadocs-core@16.6.8

## 1.4.5

### Patch Changes

- c22f6ee: bump tsdown
- Updated dependencies [c22f6ee]
  - fumadocs-core@16.5.2

## 1.4.4

### Patch Changes

- b16a32f: Switch to tsdown for bundling
- Updated dependencies [590d36a]
- Updated dependencies [98d38ff]
- Updated dependencies [446631d]
- Updated dependencies [b16a32f]
  - fumadocs-core@16.4.2

## 1.4.3

### Patch Changes

- 5210f18: Support Fumadocs 16 in `peerDependencies`.
- Updated dependencies [230c6bf]
- Updated dependencies [851897c]
- Updated dependencies [4049ccc]
- Updated dependencies [429c41a]
- Updated dependencies [5210f18]
- Updated dependencies [cbc93e9]
- Updated dependencies [42f09c3]
- Updated dependencies [55afd8a]
  - fumadocs-core@16.0.0

## 1.4.2

### Patch Changes

- b867d07: Support customize scope variables

## 1.4.1

### Patch Changes

- a3a14e7: Bump deps
- Updated dependencies [a3a14e7]
  - fumadocs-core@15.8.3

## 1.4.0

### Minor Changes

- f8a58c6: Support `preset: minimal` to disable Fumadocs specific defaults

### Patch Changes

- Updated dependencies [658fa96]
  - fumadocs-core@15.6.5

## 1.3.4

### Patch Changes

- d0f8a15: Enable `remarkNpm` by default, replace `remarkInstall` with it.
- Updated dependencies [d0f8a15]
- Updated dependencies [84918b8]
- Updated dependencies [f8d1709]
  - fumadocs-core@15.6.0

## 1.3.3

### Patch Changes

- 1b7bc4b: Add `@types/react` to optional peer dependency to avoid version conflict in monorepos
- Updated dependencies [7a45921]
- Updated dependencies [1b7bc4b]
  - fumadocs-core@15.5.2

## 1.3.2

### Patch Changes

- a6c909b: Removed unused devDependencies and migrated from `fast-glob` to `tinyglobby`
  - fumadocs-core@15.3.4

## 1.3.1

### Patch Changes

- 4ae7b4a: Support MDX in codeblock tab value
- Updated dependencies [4ae7b4a]
  - fumadocs-core@15.3.3

## 1.3.0

### Minor Changes

- 363055d: Support `/client` API for browser usage
- cf87f9d: Support `compiler.compileFile`, deprecate `skipRender` option in favour of this
- cf87f9d: Deprecate `executeMdx` in favour of `compiler.render`

### Patch Changes

- Updated dependencies [2fd325c]
- Updated dependencies [a7cf4fa]
  - fumadocs-core@15.2.0

## 1.2.1

### Patch Changes

- 6493817: Load plugins conditionally for current Fumadocs version
- Updated dependencies [c5add28]
- Updated dependencies [f3cde4f]
- Updated dependencies [7c8a690]
- Updated dependencies [b812457]
  - fumadocs-core@15.1.1

## 1.2.0

### Minor Changes

- 69f20cb: Remove `content` property from the output of `compile`

### Patch Changes

- fumadocs-core@15.0.3

## 1.1.3

### Patch Changes

- a89d6e0: Support Fumadocs v15
- Updated dependencies [5b8cca8]
- Updated dependencies [a763058]
- Updated dependencies [581f4a5]
  - fumadocs-core@15.0.0

## 1.1.2

### Patch Changes

- 3bde5cc: Support JSX nodes in TOC
  - fumadocs-core@14.7.7

## 1.1.1

### Patch Changes

- b9601fb: Update Shiki
- 1142b8c: Support `createCompiler` API
- Updated dependencies [b9601fb]
  - fumadocs-core@14.7.6

## 1.1.0

### Minor Changes

- f2e880f: Deprecate `content`, prefer `body` instead

### Patch Changes

- f2e880f: Support more options for `compile()`
- Updated dependencies [777188b]
  - fumadocs-core@14.7.5

## 1.0.0

### Major Changes

- 82ff9ec: **Remove GitHub remote integration**

  **why:** It should be equivalent to `next-mdx-remote` but include extra functionalities by Fumadocs, like built-in MDX plugins, table of contents and frontmatter parsing.

  **migrate:** Implement your own content source, or see our Sanity/BaseHub examples for CMS usages.

## 0.2.4

### Patch Changes

- 4766292: Support React 19
- Updated dependencies [4dfde6b]
- Updated dependencies [bebb16b]
- Updated dependencies [4766292]
- Updated dependencies [050b326]
  - fumadocs-core@14.6.0

## 0.2.3

### Patch Changes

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

## 0.2.2

### Patch Changes

- 0c251e5: Bump deps
- Updated dependencies [7dabbc1]
- Updated dependencies [0c251e5]
- Updated dependencies [3b56170]
  - fumadocs-core@13.4.2

## 0.2.1

### Patch Changes

- 758013f: Use Fumadocs Remark Image instead of `rehype-img-size`
- Updated dependencies [36b771b]
- Updated dependencies [61b91fa]
  - fumadocs-core@13.2.2

## 0.2.0

### Minor Changes

- e6e1d9f: Improve Hot Reload

### Patch Changes

- fumadocs-core@12.4.1

## 0.1.0

### Minor Changes

- ca7d0f4: Support built-in search index build utility

### Patch Changes

- Updated dependencies [ca7d0f4]
  - fumadocs-core@12.3.2

## 0.0.2

### Patch Changes

- a39dbcb: Support Github Integration
- Updated dependencies [a39dbcb]
  - fumadocs-core@12.1.1

## 0.0.1

### Patch Changes

- e7f4edf: Support remote MDX files with `@fumadocs/remote-mdx`
  - fumadocs-core@12.0.7

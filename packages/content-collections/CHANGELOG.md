## @fumadocs/content-collections@2.0.0

### Support `staticParams` and Fumadocs 17

- Support `staticParams` in `frontmatterSchema` and `metaSchema`.
- Support Fumadocs 17, and require `fumadocs-core` 16.18.3 or later.

## @fumadocs/content-collections@1.3.3

### Smaller highlighted code in MDX

- MDX pages compile the tokens of code blocks into HTML, so pages are smaller and build faster: about 45% less build time on a 300-page site.
- The `span` of MDX components no longer applies to tokens, and `code` gets the HTML of a code block instead of children. Set `rehypeCodeOptions: { tokens: 'jsx' }` to keep them.
- `rehypeCode()` of `fumadocs-core` accepts the `tokens` option, and Sätteri uses it instead of its own.
- Deprecated `HighlightCompileOptions` of `@fumadocs/satteri/rehype-code`, use `RehypeCodeFromHighlighterOptions`.

## @fumadocs/content-collections@1.3.2

### Smaller installs

- `fumadocs-preview` no longer bundles three copies of Shiki's languages and themes, about 30 MB less.
- `fumadocs-preview` no longer depends on `dotenv`.
- `@fumadocs/language` and the content source packages no longer ship source maps.
- `create-fumadocs-app` is 28 KB smaller.

### Faster preview

- `fumadocs-preview` highlights code blocks 5 to 8 times faster with `@pierre/highlights`.

## @fumadocs/content-collections@1.3.1

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## @fumadocs/content-collections@1.3.0

### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

# @fumadocs/content-collections

## 1.2.9

### Patch Changes

- 2d8f596: fix `npm pack` skipping nested `node_modules`
- Updated dependencies [2d8f596]
  - fumadocs-core@16.7.14

## 1.2.8

### Patch Changes

- 690ddb9: bundle more deps
- Updated dependencies [690ddb9]
  - fumadocs-core@16.7.13

## 1.2.7

### Patch Changes

- 5453502: use Shiki.js v4
- Updated dependencies [5453502]
  - fumadocs-core@16.6.8

## 1.2.6

### Patch Changes

- c22f6ee: bump tsdown
- Updated dependencies [c22f6ee]
  - fumadocs-core@16.5.2

## 1.2.5

### Patch Changes

- b16a32f: Switch to tsdown for bundling
- Updated dependencies [590d36a]
- Updated dependencies [98d38ff]
- Updated dependencies [446631d]
- Updated dependencies [b16a32f]
  - fumadocs-core@16.4.2

## 1.2.4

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

## 1.2.3

### Patch Changes

- a3a14e7: Bump deps
- Updated dependencies [a3a14e7]
  - fumadocs-core@15.8.3

## 1.2.2

### Patch Changes

- 68c92f9: Fix type issues on v1.2
- Updated dependencies [0b53056]
- Updated dependencies [3490285]
  - fumadocs-core@15.7.7

## 1.2.1

### Patch Changes

- 1b7bc4b: Add `@types/react` to optional peer dependency to avoid version conflict in monorepos
- Updated dependencies [7a45921]
- Updated dependencies [1b7bc4b]
  - fumadocs-core@15.5.2

## 1.2.0

### Minor Changes

- 7b4a505: Add `remarkCodeTab` by default

### Patch Changes

- df244e8: Prepare for Content Collections v1
  - fumadocs-core@15.3.4

## 1.1.8

### Patch Changes

- a06af26: Support pages without `title`
- Updated dependencies [08236e1]
- Updated dependencies [a06af26]
  - fumadocs-core@15.0.6

## 1.1.7

### Patch Changes

- a89d6e0: Support Fumadocs v15
- Updated dependencies [5b8cca8]
- Updated dependencies [a763058]
- Updated dependencies [581f4a5]
  - fumadocs-core@15.0.0

## 1.1.6

### Patch Changes

- 3550efc: Fix remark image default config
  - fumadocs-core@14.6.3

## 1.1.5

### Patch Changes

- 8ef00dc: Improve types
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

## 1.1.4

### Patch Changes

- 0c251e5: Bump deps
- Updated dependencies [7dabbc1]
- Updated dependencies [0c251e5]
- Updated dependencies [3b56170]
  - fumadocs-core@13.4.2

## 1.1.3

### Patch Changes

- dfd8ac4: Fix type errors

## 1.1.2

### Patch Changes

- 758013f: Use Fumadocs Remark Image instead of `rehype-img-size`
- Updated dependencies [36b771b]
- Updated dependencies [61b91fa]
  - fumadocs-core@13.2.2

## 1.1.1

### Patch Changes

- c7aa090: Improve Fumadocs OpenAPI support
- Updated dependencies [17fa173]
  - fumadocs-core@13.2.1

## 1.1.0

### Minor Changes

- bc80ce3: Support dynamic resolving plugins

### Patch Changes

- Updated dependencies [fccdfdb]
- Updated dependencies [2ffd5ea]
  - fumadocs-core@12.5.4

## 1.0.3

### Patch Changes

- 6e9d4bf: Add `icon` and `root` fields to meta schema
- 2db6172: Add `cwd` option by default

## 1.0.2

### Patch Changes

- dd1e4f3: Change type definitions of built-in schemas
  - fumadocs-core@12.4.1

## 1.0.1

### Patch Changes

- 8efc775: Fix Content Collections compatibility
  - fumadocs-core@12.4.0

## 1.0.0

### Major Changes

- a25b3d1: Support Content Collections integration

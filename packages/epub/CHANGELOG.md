## fumadocs-epub@1.2.10

### Fumadocs 17 support

- Support Fumadocs 17 in `peerDependencies`.

## fumadocs-epub@1.2.9

### Keep local images with a query or fragment in EPUB exports

- Local images referenced with a query string or fragment, like `/logo.png?v=2`, are embedded instead of dropped.

## fumadocs-epub@1.2.8

### Restore chapter heading links in EPUB exports

- Same-chapter links jump to the same heading IDs used on the documentation site.

### Fix EPUB links between chapters

- Links to pages included in an EPUB now open their chapters inside the book.

### Embed reference-style images in EPUB exports

- Reference-style Markdown images are embedded like inline images.

### Export EPUB chapters in the selected language

When the language matches a configured source locale, the EPUB uses its localized chapters in navigation order.

### Support localized EPUB download filenames

The export route now returns a standards-compatible attachment header for Unicode filenames.

### Preserve task completion in EPUB exports

- EPUB chapters show which Markdown tasks are complete.

## fumadocs-epub@1.2.7

### Smaller installs

- `fumadocs-preview` no longer bundles three copies of Shiki's languages and themes, about 30 MB less.
- `fumadocs-preview` no longer depends on `dotenv`.
- `@fumadocs/language` and the content source packages no longer ship source maps.
- `create-fumadocs-app` is 28 KB smaller.

### Faster preview

- `fumadocs-preview` highlights code blocks 5 to 8 times faster with `@pierre/highlights`.

### Fewer dependencies

- Removed unused and type-only dependencies.
- `fumadocs-twoslash` takes `@types/hast` as an optional peer dependency, like `fumadocs-core`.

## fumadocs-epub@1.2.6

### Keep images with percent-encoded paths

- `![](my%20image.png)` now resolves to `my image.png` instead of being dropped from the book.

## fumadocs-epub@1.2.5

### Processed Markdown in EPUB chapters

- Chapters read the processed Markdown of pages by default, instead of the raw MDX with its frontmatter, imports and JSX.

## fumadocs-epub@1.2.4

### Export without a bundler

- Use the named `EPub` export of `epub-gen-memory`, its CommonJS default export broke the export on runtimes without a bundler, like Astro.

## fumadocs-epub@1.2.3

### Fix Markdown output and search records

- `remarkImage()` with `onError: 'hide'` removes the right images when a paragraph has several, and Sätteri removes them from the Markdown too.
- `files` code blocks of `remarkMdxFiles()` nest the entries under the last item of a folder (after `└──`), and trees indented with spaces only.
- The remark and rehype plugins no longer slow down quadratically on large documents, like `rehypeToc()` taking 17 ms instead of 239 ms on a 5 MB page.
- `fumadocs-epub` removes every unresolved image, the second of two adjacent ones was kept.
- Sätteri: headings with expression props, like `<Badge value={1} />` or local images, compile again, without these elements in their `toc` entry.
- Sätteri: `remarkStructure()` records every node type listed in `types`, like `fumadocs-core`. A blockquote is one search record instead of two. In the Markdown, includes and type tables stay inside their list item or blockquote, heading IDs no longer break setext and closed ATX headings, and nested replacements no longer duplicate the source after them.

## fumadocs-epub@1.2.2

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## fumadocs-epub@1.2.1

### `createEpubExportAPI()`

A route handler for the EPUB export, replacing the auth check and response headers you had to write yourself:

```ts
// app/export/epub/route.ts
import { createEpubExportAPI } from 'fumadocs-epub';
import { source } from '@/lib/source';

export const { GET } = createEpubExportAPI({
  source,
  title: 'Documentation',
  author: 'Your Team',
  secret: process.env.EXPORT_SECRET,
});
```

`secret` is required: requests must send `Authorization: Bearer <secret>`, and the route answers `503` while the secret itself is unset, so a missing environment variable cannot leave the export open. It also takes `filename` (default `docs.epub`) and every option of `exportEpub()`, which stays available for public routes and scripts.

## fumadocs-epub@1.2.0

### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

# fumadocs-epub

## 1.1.0

### Minor Changes

- cf0ec91: Update min Fumadocs version

### Patch Changes

- Updated dependencies [68c2b49]

## 1.0.2

### Patch Changes

- 2d8f596: fix `npm pack` skipping nested `node_modules`
- Updated dependencies [2d8f596]
  - fumadocs-core@16.7.14

## 1.0.1

### Patch Changes

- 690ddb9: bundle more deps
- Updated dependencies [690ddb9]
  - fumadocs-core@16.7.13

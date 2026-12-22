# Fumadocs MDX 12 to 16

Fumadocs MDX has moved collections from generated files (`.source`) into the code of the app. Coming from any older version, migrate to the state below directly and skip the changes in between.

Requirements: Node.js 22.15+ or 23.5+, `fumadocs-core` 17 for the newest version, and `next.config` as ESM (`next.config.mjs`, `next.config.mts`, or `"type": "module"`).

## The Collections

`source.config.ts` keeps only `defineConfig()` with the global options. The collections move to the module that calls `loader()`, usually `lib/source.ts`, with `defineDocs` and `defineCollections` from `fumadocs-mdx/macro`:

```ts title="source.config.ts (before)"
import { defineConfig, defineDocs, frontmatterSchema, metaSchema } from 'fumadocs-mdx/config';
import { z } from 'zod';

export const docs = defineDocs({
  dir: 'content/docs',
  docs: { schema: frontmatterSchema.extend({ author: z.string().optional() }) },
  meta: { schema: metaSchema },
});

export default defineConfig({
  lastModifiedTime: 'git',
  mdxOptions: { remarkPlugins: [myPlugin] },
});
```

```ts title="source.config.ts (after)"
import { defineConfig } from 'fumadocs-mdx/config';

export default defineConfig({
  mdxOptions: { remarkPlugins: [myPlugin] },
});
```

```ts title="lib/source.ts (after)"
import { defineDocs } from 'fumadocs-mdx/macro';
import { loader } from 'fumadocs-core/source';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';

export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: pageSchema.extend({ author: z.string().optional() }),
    lastModified: true,
  },
  meta: { schema: metaSchema },
});

export const source = loader(docs.toFumadocsSource(), { baseUrl: '/docs' });
```

- `frontmatterSchema` of `fumadocs-mdx/config` is `pageSchema` of `fumadocs-core/source/schema`. They need Zod 4: update `zod`, or import from `zod/v4` with Zod 3.25.
- Write the options inline in the call, with `dir`, `files` and `async` as literals.
- `loader({ baseUrl, source, ...options })` still works, `loader(source, { baseUrl, ...options })` is the same.
- Delete an empty `source.config.ts`. `createMDX()` in `next.config` stays.

Then remove what belonged to the generated files:

- The imports of `@/.source`, `collections/*` and `fumadocs-mdx:collections/*`, and their path aliases in `tsconfig.json`.
- The script that runs the `fumadocs-mdx` command, like `"postinstall": "fumadocs-mdx"`, also inside other scripts like `types:check`. The command no longer exists.

## The Content of a Page

Collections are lazy by default. `page.data` has the frontmatter, and the content loads on demand:

| Before                                                  | After                                                                                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `page.data.body`, `page.data.toc`                       | `const { body: MDX, toc } = await page.data.load()`                                                                                 |
| `page.data.structuredData`                              | `await page.data.structuredData()`                                                                                                  |
| `page.data.lastModified` with `lastModifiedTime: 'git'` | `page.data.lastModified` with `lastModified: true` on the collection. It's a `Date`, or `undefined` for a file that isn't committed |
| `page.data._file.path`, `page.file.path`                | `page.path`                                                                                                                         |
| `page.data._file.absolutePath`                          | `page.absolutePath`                                                                                                                 |
| `page.data._exports`                                    | `(await page.data.load())._exports`                                                                                                 |
| `page.data.content`, reading the file by hand           | `await page.data.getText('raw')`, or `await page.data.getText('processed')` for Markdown                                            |

A site that reads the content of all pages in many places can set `async: false` on the `docs` of its collection, then `body`, `toc` and `structuredData` stay on `page.data`.

The list of pages renders no content, so a sitemap or an index page needs no `load()`.

## Options

| Before                                                 | After                                                                     |
| ------------------------------------------------------ | ------------------------------------------------------------------------- |
| `lastModifiedTime: 'git'`, `plugins: [lastModified()]` | `lastModified: true` in the `docs` of the collection                      |
| `getDefaultMDXOptions()`                               | `applyMdxPreset()` from `fumadocs-mdx/config`                             |
| `createMDXSource(blog)`                                | `blog.toFumadocsSource()` of the macro collection                         |
| `createMDXSource(docs, meta)`                          | One `defineDocs()`, and `docs.toFumadocsSource()`                         |
| `resolveFiles()`, `fumadocs-mdx/runtime/*`             | `toFumadocsSource()`                                                      |
| Several folders in `dir`                               | One `dir` with `files` patterns, or a collection each and a source record |
| `postprocess.includeProcessedMarkdown: true`           | Remove it, it's the default                                               |
| `generateManifest`, `transform`                        | Do it in the code of the app, from `source.getPages()`                    |
| `fumadocs-mdx/plugins/*`                               | Removed with the generated files                                          |

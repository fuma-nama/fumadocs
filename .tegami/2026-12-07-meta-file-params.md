---
packages:
  'fumadocs-core': minor
  'fumadocs-mdx': patch
  '@fumadocs/local-content': patch
  '@fumadocs/astro': patch
---

### Nearest `staticParams` of path params

- `fumadocs-core`: refactored path params: each `[name]` takes its values from the nearest list, so a page's own `staticParams` replace the list of its folder instead of narrowing it.
- `fumadocs-core`: the `staticParams` of shared meta files (`meta.$.json`) apply to path params.
- `fumadocs-core`: a shared `meta.$.json` next to a localized meta file like `meta.cn.json` no longer throws in a dynamic folder, and works like in a normal folder.
- `fumadocs-core`: refactored file priority with i18n: a file of the locale takes priority over a shared file (`$`), and a shared file over a file of the fallback locale, regardless of their order in the source.
- `fumadocs-core`: added `getFolderParams()`, which lists the params of dynamic folders for content sources that run meta files ahead of the loader.
- `fumadocs-mdx`: meta files in code run for each folder generated for the pages of their folder.
- `@fumadocs/local-content`: meta files in code run for each folder generated for the pages of their folder.
- `@fumadocs/astro`: meta files in code run for each folder generated for the pages of their folder, and outside dynamic folders like in Fumadocs MDX.

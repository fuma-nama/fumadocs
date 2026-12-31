## @fumadocs/linear@0.1.2

### Fix slugs generated from non-Latin titles

- Pages titled in languages such as Japanese, Korean, Hindi, Thai or Russian keep every letter in their URL: `ガイド` was `/カイト`, and pages named `バス` and `パス` had the same path. The URLs of these pages change unless they have a `Slug` in Notion.

## @fumadocs/linear@0.1.1

### Fumadocs 17 support

- Support Fumadocs 17 in `peerDependencies`.

## @fumadocs/linear@0.1.0

### New package: `@fumadocs/linear`

- Publish Linear documents as a content source, with their pages as folders in the order of Linear.
- Render their Markdown with collapsible sections as accordions, and links between documents pointing to their pages.
- Serve the images uploaded to Linear with `createLinearFileHandler()`.
- Use it as a framework plugin with `@fumadocs/linear/press`.

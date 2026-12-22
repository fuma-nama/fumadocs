# Upgrade Fumadocs, Step by Step

Do the steps in this order. The guides of the major versions follow below, skip those that the site has already. A type check finds removed imports and options, but not the selectors, CSS variables and element IDs that a new version renamed: those fail silently, so search for them.

## 1. Record the State Before

Run the type check and the build of the project before you change anything, like `npx tsc --noEmit` and the `build` script. What fails now isn't caused by the upgrade.

List what the site customizes, because this is what an upgrade breaks:

```bash
# everything imported from Fumadocs
grep -rnE "from ['\"](fumadocs-|@fumadocs/)" --include='*.ts' --include='*.tsx' --include='*.mts' --include='*.mjs' --include='*.js' --exclude-dir=node_modules --exclude-dir=.next .
# styles and scripts that depend on the markup of Fumadocs or Radix UI
grep -rnE "data-\[?state|data-radix|--radix-|#nd-|--fd-|\bfd-|asChild|forceMount" --include='*.tsx' --include='*.css' --include='*.mdx' --exclude-dir=node_modules --exclude-dir=.next .
```

## 2. Update the Packages

- Update all `fumadocs-*` and `@fumadocs/*` packages together. `fumadocs-ui` needs the exact version of `fumadocs-core` that it was released with.
- Update what the new versions need too, like Next.js, React and Tailwind CSS. The requirements of each major version are below. An upgrade without them doesn't build, so they are part of it, also when they have breaking changes of their own.
- Install what the site imports itself but only had through Fumadocs, like `lucide-react`, `shiki`, or `@radix-ui/*` packages. Check with `npm ls <package>` or the `package.json`.

## 3. Migrate

Go through the major versions from the oldest to the newest. For each removed import, option or selector, use the replacement of the newest version directly, not the one in between.

Components that were installed with the Fumadocs CLI, or copied from Fumadocs, live in the project (often in `components/layout`, `components/toc`, `components/ui`). They are code of the site now:

- Keep them, with their changes. Fix only their imports from `fumadocs-core` and `fumadocs-ui`.
- They can keep using `@radix-ui/*` when the project depends on these packages itself. Radix UI attributes like `data-state` stay correct on components that render Radix UI, and are wrong only on components that render Fumadocs UI.

## 4. Verify

1. Run the type check, then the build. Compare them with step 1.
2. Run the second search of step 1 again. For each match, find out which component renders the element, and check that it still sets the attribute.
3. Start the built site, and open a docs page in light and dark mode, and on a small screen. Compare: the navbar, the sidebar with its folders, the table of contents, the search dialog, code blocks, tabs and accordions.
4. Compare the sidebar item by item: the same tabs, links, pages, folders and icons, with the same spacing. Without a browser, compare the text of the sidebar in the built HTML with the build of step 1.
5. A customized part looks like it did before the upgrade. If it can't, name it in the summary, and never remove a customization to make an error go away.

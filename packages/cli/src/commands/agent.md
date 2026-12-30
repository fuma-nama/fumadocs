# Set up the docs

Set up the docs of this project yourself, from the site to its pages and design. Decide from the project and what the user asked for, and ask only what neither can tell you.

## 1. Study the project

Find out who uses it, what for, and what they need to know first. Read the README, the public API, the examples, and the docs and branding it already has.

## 2. Create the site

Use the docs site if there is one. Otherwise, choose what fits the project.

For a site of its own, like `docs`, or `apps/docs` in a monorepo:

```bash
npx create-fumadocs-app@latest docs --template <template> --pm <npm|pnpm|yarn|bun> --install --yes
```

| Framework      | Template                                  | Static hosting, without a server |
| -------------- | ----------------------------------------- | -------------------------------- |
| Next.js        | `+next+fuma-docs-mdx`, the default choice | `+next+fuma-docs-mdx+static`     |
| TanStack Start | `tanstack-start`                          | `tanstack-start-spa`             |
| React Router   | `react-router`                            | `react-router-spa`               |
| Waku           | `waku`                                    |                                  |
| Astro          | `astro`                                   | `astro`                          |

For docs inside an existing app of one of these frameworks, run this in its folder. It adds the docs beside the existing routes, and prints what is left to do by hand:

```bash
npx @fumadocs/cli@latest init
```

The styles it adds need Tailwind CSS 4. In an app without Tailwind, import `fumadocs-ui/style.css` in their place.

## 3. Write the pages

Write them in `content/docs`, in place of the sample pages:

- Give each task that readers come for a page, the most common first. `index` is the quick start: what the product is for in one sentence, how to install it, and the shortest way to a useful result.
- Put the options and commands that readers look up in a reference, generated from the code where step 5 has a tool for it.
- Start a page with the smallest example that works, then add one variation at a time. Rare cases come last.
- Give a code block a `title`: the path of a file, or `Output` for a result.
- Show code instead of describing it. Keep a sentence only if readers would do something differently without it.
- Take samples from the examples and tests of the product, or run them. Read the code to learn what an option does, and leave out what you can't confirm.
- When the project has docs already, keep their terms and tone.

Syntax and components: https://fumadocs.dev/docs/markdown.md. The sidebar: https://fumadocs.dev/docs/page-conventions.md

## 4. Design it for the product

- **Name and logo:** in `lib/shared.ts` and `lib/layout.shared.tsx`, whose `nav.title` takes JSX. Add a favicon, like `app/icon.svg` on Next.js.
- **Repository:** `gitConfig` in `lib/shared.ts`. The docs page links to the source of each page, so add the folder of the site to its `githubUrl`. Without a repository, remove these links there and in `lib/layout.shared.tsx`.
- **Colors:** the global CSS file imports a color scheme, `fumadocs-ui/css/neutral.css`. The others are `black`, `vitepress`, `dusk`, `catppuccin`, `ocean`, `purple`, `solar`, `emerald`, `ruby` and `aspen`. After the imports, set `--color-fd-primary` to the brand color in `@theme`, and to a lighter tint in `.dark`.
- **Layout:** the docs layout and page files import `fumadocs-ui/layouts/docs`. `notebook`, `flux`, `glass` and `spacious` are the other layouts.
- **Open Graph images:** `generateOGImage()` takes `primaryColor`, `primaryTextColor` and `icon`. On Next.js, set `metadataBase` to the URL of the site.
- **Home page of a new site:** design your own, or start from an art style, which replaces the home page and the fonts:

```bash
npx @fumadocs/cli@latest feature home --yes --template <template>
```

{home}

All of the UI can be replaced with your own: https://fumadocs.dev/docs/guides/customize-ui.md

## 5. Add features

A new site has search, Open Graph images and `llms.txt` already, and an app after `init` has search. Add what these docs need, in the folder of the site:

{features}

Type tables and Twoslash read the package they document, so add it to the `devDependencies` of the site. When it is in the folder above, that is `npm i -D ..`, or `pnpm add -D ..`.

For anything else, like an API reference from OpenAPI, find its page in https://fumadocs.dev/llms.txt

## 6. Check the site

Build it, then open it on desktop and phone, in light and dark mode. Check that every page is in the sidebar, that search, links and code samples work, and that nothing of the template is left. Tell the user what you made, how to start it, and what you couldn't confirm.

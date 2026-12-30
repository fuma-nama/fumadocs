# Design the site

Choose from what Fumadocs has designed and tested: an art style, a color scheme and a layout that suit the product. With its name, logo and brand color, they make the site look like its product. Don't restyle the components, or build your own for the sidebar, the navbar or the search.

## Find the Brand

| What            | Where to look                                                                   |
| --------------- | ------------------------------------------------------------------------------- |
| The logo        | An SVG in the repository, the header of the website, or its favicon             |
| The brand color | The fill of the logo, a `--primary` CSS variable, or the `theme-color` meta tag |
| Light or dark   | The default look of the website                                                 |

When the product has no brand, write its name as text and pick one accent color. Keep everything else neutral.

## Name and Logo

| File                    | Change                                                                                                                                                                                                                                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/shared.ts`         | `appName`, and `gitConfig`: the repository that the navbar links to                                                                                                                                                                                                                                                                             |
| The docs page file      | Its `githubUrl` prop is the "edit on GitHub" link, to `content/docs/` in that repository. Add the folder of the site when it is in a sub folder, or delete the prop when the docs are not in that repository                                                                                                                                    |
| `lib/layout.shared.tsx` | `nav.title` takes JSX: the logo as an inline SVG of about 20px before the name, or alone when it spells the name. One color logos use `fill="currentColor"`. A logo with a gradient or a mask goes in `public/`, shown with an `<img>`. Inline, it can disappear, because the layout renders the title twice and both copies have the same `id` |
| The favicon             | The mark of the logo, square, at the place the project facts below name                                                                                                                                                                                                                                                                         |

Links in the navbar and other layout options: https://fumadocs.dev/docs/ui/layouts/links.md

## Art Style

An art style is a designed home page, `components/home-page.tsx`, and the typefaces of the site, `theme.css`. `studio` also writes `components/home-graphics.tsx`, and shows the product itself on the first screen: a live demo, a picture or its code. Pick the one that suits the brand:

```bash
npx @fumadocs/cli@latest feature home --yes --template <template>
```

| Template         | Style |
| ---------------- | ----- |
| {home-templates} |

The command prints what is left to connect under "What is Next?". Then change only the `content` object at the top of `components/home-page.tsx`, and add the demo and the pictures it shows. The comment on each field says what to write, and `code` is a template string: write a backtick as `` \` `` and `${` as `\${`.

- Show the real thing: a demo that the product already has as a component, copied with its stylesheet, a current screenshot from its repository or website, or code with the output that it printed.
- Write no other components and styles, and no jokes or slogans that the product doesn't use itself.
- Delete what is left of the template, like its texts, links and icon, and pictures that no page uses.

When the product already has a website, redirect the home page to the docs and link the website in the navbar. The style still sets the typefaces of the docs.

## Colors

The global CSS file imports a color scheme, `fumadocs-ui/css/neutral.css`. Change the import to pick another one:

| Color scheme         | Look                                                        |
| -------------------- | ----------------------------------------------------------- |
| `neutral`, `black`   | Gray, so that the brand color stands out                    |
| `vitepress`          | White, with indigo links                                    |
| `solar`              | Gray, with a muted blue, and almost black in the dark theme |
| `ocean`, `ruby`      | Light gray, and deep blue or wine red in the dark theme     |
| `emerald`, `purple`  | Tinted with mint or lavender                                |
| `aspen`              | Tinted with olive green                                     |
| `dusk`, `catppuccin` | Soft, bluish grays, with rose or violet                     |

Set the primary color to the brand color after the imports, where it also replaces the color an art style sets in `theme.css`. It colors the active sidebar item, buttons and highlighted lines of code:

```css
@theme {
  /* on a light background: dark enough to read as text */
  --color-fd-primary: hsl(221, 83%, 45%);
}

.dark {
  /* on a dark background: a lighter tint of the same hue */
  --color-fd-primary: hsl(221, 90%, 72%);
}
```

Set `--color-fd-primary-foreground` too when the text on buttons is hard to read. All variables: https://fumadocs.dev/docs/ui/theme.md

Open Graph images have their own color. In the file that imports `fumadocs-ui/og`, pass a translucent tint of the brand color as `primaryColor`, like `rgba(37, 99, 235, 0.3)`, and the logo as `icon`. With Next.js, also set `metadataBase` in the metadata of the root layout to the URL of the site. Without it, the images get a localhost URL outside Vercel.

## Layout

| Layout     | Use it for                                                        |
| ---------- | ----------------------------------------------------------------- |
| `docs`     | The default: sidebar, page and table of contents. Fits most sites |
| `notebook` | Large docs with several sections: a top navbar and a compact page |
| `flux`     | Small sites that want a minimal, floating navigation              |
| `glass`    | Brands with a strong visual style: floating, translucent panels   |

To switch, change `fumadocs-ui/layouts/docs` in the docs layout file and `fumadocs-ui/layouts/docs/page` in the docs page file to the other layout, like `fumadocs-ui/layouts/notebook` and `fumadocs-ui/layouts/notebook/page`. Options: https://fumadocs.dev/docs/ui/layouts.md

## Checking

```bash
{build}
{command}
```

Then open the home page and a docs page in light and dark mode. The logo must be visible in both, and the primary color readable as text.

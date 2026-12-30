# Change the look

These are the places for the common changes. The code of the site is yours, so anything else can change too, see "Components" below.

## Name and Logo

| File                    | Change                                                                                                                                                                                                                                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/shared.ts`         | `appName`, and `gitConfig`: the repository that the navbar links to                                                                                                                                                                                                                                                                             |
| The docs page file      | Its `githubUrl` prop is the "edit on GitHub" link, to `content/docs/` in that repository. Add the folder of the site when it is in a sub folder, or delete the prop when the docs are not in that repository                                                                                                                                    |
| `lib/layout.shared.tsx` | `nav.title` takes JSX: the logo as an inline SVG of about 20px before the name, or alone when it spells the name. One color logos use `fill="currentColor"`. A logo with a gradient or a mask goes in `public/`, shown with an `<img>`. Inline, it can disappear, because the layout renders the title twice and both copies have the same `id` |
| The favicon             | The mark of the logo, square, at the place the project facts below name                                                                                                                                                                                                                                                                         |

Links in the navbar and other layout options: https://fumadocs.dev/docs/ui/layouts/links.md

## Home Page

The home page is a normal page of the app. To start from a designed one, an art style adds `components/home-page.tsx` and the typefaces of the site, `theme.css`:

```bash
npx @fumadocs/cli@latest feature home --yes --template <template>
```

| Template         | Style |
| ---------------- | ----- |
| {home-templates} |

The `content` object at the top of the file has the texts, and the components below it are the design. `studio` also adds `components/home-graphics.tsx`, for a live demo, a picture or the code of the product.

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

The primary color is the one of the active sidebar item, buttons and highlighted lines of code. Set it after the imports, where it also replaces the color of an art style:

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

`--color-fd-primary-foreground` is the text on buttons. All variables: https://fumadocs.dev/docs/ui/theme.md

Open Graph images have their own color. In the file that imports `fumadocs-ui/og`, pass a translucent tint of the brand color as `primaryColor`, like `rgba(37, 99, 235, 0.3)`, and the logo as `icon`. With Next.js, also set `metadataBase` in the metadata of the root layout to the URL of the site. Without it, the images get a localhost URL outside Vercel.

## Layout

| Layout     | Use it for                                                        |
| ---------- | ----------------------------------------------------------------- |
| `docs`     | The default: sidebar, page and table of contents. Fits most sites |
| `notebook` | Large docs with several sections: a top navbar and a compact page |
| `flux`     | Small sites that want a minimal, floating navigation              |
| `glass`    | Brands with a strong visual style: floating, translucent panels   |

To switch, change `fumadocs-ui/layouts/docs` in the docs layout file and `fumadocs-ui/layouts/docs/page` in the docs page file to the other layout, like `fumadocs-ui/layouts/notebook` and `fumadocs-ui/layouts/notebook/page`. Options: https://fumadocs.dev/docs/ui/layouts.md

## Components

| To change                                                    | Use                                                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Parts of a layout, like a banner in the sidebar              | The props of the layout, which take JSX                                                          |
| The code of a layout                                         | `npx @fumadocs/cli@latest add layouts/docs` copies it into the project. Import the copy instead  |
| Its sidebar, header or search button                         | The `slots` of the layout take your own components: https://fumadocs.dev/docs/ui/layouts/docs.md |
| The code of a component                                      | `npx @fumadocs/cli@latest add <component>`                                                       |
| What Markdown renders, like headings, or your own components | The MDX components of the project                                                                |

More: https://fumadocs.dev/docs/{framework}/guides/customize-ui.md

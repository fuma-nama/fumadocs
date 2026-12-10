# Design the site

A few precise changes make the site look like its product: the name, the logo, an art style, one color and the layout. Don't restyle the components.

## Find the Brand

| What            | Where to look                                                                   |
| --------------- | ------------------------------------------------------------------------------- |
| The logo        | An SVG in the repository, the header of the website, or its favicon             |
| The brand color | The fill of the logo, a `--primary` CSS variable, or the `theme-color` meta tag |
| Light or dark   | The default look of the website                                                 |

When the product has no brand, write its name as text and pick one accent color. Keep everything else neutral.

## Name and Logo

| File                    | Change                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `lib/shared.ts`         | `appName`, and `gitConfig`: the repository that the navbar links to                                                                                                                                          |
| The docs page file      | Its `githubUrl` prop is the "edit on GitHub" link, to `content/docs/` in that repository. Add the folder of the site when it is in a sub folder, or delete the prop when the docs are not in that repository |
| `lib/layout.shared.tsx` | `nav.title` takes JSX: the logo as an inline SVG of about 20px before the name, or alone when it spells the name. One color logos use `fill="currentColor"`                                                  |
| The favicon             | The mark of the logo, square, at the place the project facts below name                                                                                                                                      |

Links in the navbar and other layout options: https://fumadocs.dev/docs/ui/layouts/links.md

## Art Style

The site has one art style: `components/home-page.tsx` is its home page, and `theme.css` sets its typefaces, for the docs and code blocks too. Each style takes the same `content`, so pick the one that suits the brand. This replaces both files:

```bash
npx @fumadocs/cli@latest feature home --yes --template <template>
```

| Template         | Style |
| ---------------- | ----- |
| {home-templates} |

Then change only the `content` object at the top of `components/home-page.tsx`. The comment on each field says what to write, and `code` is a template string: write a backtick as `` \` `` and `${` as `\${`.

When the product already has a website, redirect the home page to the docs and link the website in the navbar. The style still sets the typefaces of the docs.

## Colors

The global CSS file, which the root layout imports, has a color preset:

```css
@import 'fumadocs-ui/css/neutral.css';
```

| Preset       | Look                             |
| ------------ | -------------------------------- |
| `neutral`    | Gray, the default                |
| `black`      | Gray with a pure black dark mode |
| `vitepress`  | Indigo                           |
| `ocean`      | Blue, with a navy dark mode      |
| `solar`      | Muted blue                       |
| `emerald`    | Teal green                       |
| `aspen`      | Olive green                      |
| `ruby`       | Red                              |
| `dusk`       | Pink, with a purple dark mode    |
| `purple`     | Purple                           |
| `catppuccin` | Pastel purple                    |

Pick the preset closest to the brand: `neutral` or `black` fits most. Then set the primary color to the brand color, after the imports, where it also replaces the color an art style sets in `theme.css`. It colors the active sidebar item, buttons and highlighted lines of code:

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

Open Graph images have their own color. In the file that imports `fumadocs-ui/og`, pass a translucent tint of the brand color as `primaryColor`, like `rgba(37, 99, 235, 0.3)`, and the logo as `icon`.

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
npx @fumadocs/cli@latest agent
```

Then open the home page and a docs page in light and dark mode. The logo must be visible in both, and the primary color readable as text.

# Landing design

The landing is a sheet of the Fumadocs poster: paper, ink, one orange signal and a white docs machine. Every section shows the real product as an object a visitor can operate, and every number, label and mark on the page is real.

Each rule below comes with its reason.

## Vocabulary

Every section after the hero is built from the same parts:

- **Print:** the `Heading`, a short paragraph, and the section's function in mono under a rule.
- **Spine band:** real metrics, one emblem of the family in a frame drawn by its corners, perforations and chevrons.
- **Picture:** a product photograph. One white device of the machine's family, with live Fumadocs UI on its screen, posed in 3D on a baked set lit by its own pattern of light.

A new section varies the arrangement of these parts, the stage's proportion, the camera, the set's light and the device's form. It never brings a new visual world: no flat panel of app UI, no paper prop standing in for the product, no other palette.

## Colour

| Token          | Light                      | Dark (black edition) | Use                                                             |
| -------------- | -------------------------- | -------------------- | --------------------------------------------------------------- |
| `--paper`      | `#cfcdc6`                  | `#161615`            | the ground                                                      |
| `--ink`        | `#191917`                  | `#e8e6e0`            | text and every drawn mark                                       |
| `--orange`     | `hsl(41 100% 40%)`         | `#fff383`            | the signal: the wordmark, one focus per figure, the main action |
| `--orange-ink` | the signal, 55% with black | the signal           | small text in the signal, AA on the ground                      |
| `--on-orange`  | `#191917`                  | `#191917`            | text and pictograms on the signal                               |
| `--body`       | `#f1f0ec`                  | `#2a2a28`            | the machine's grained body                                      |

- Orange is a signal, never a ground. One orange focus per figure lets the eye find the point at once.
- The signal is the primary of the docs' framework section (`--framework-color` in `app/global.css`), so the landing and the docs share one primary. The OG images and the banner use its light value.
- Sets and artwork use only the neutral axis between paper and ink: OKLCH chroma at most the paper's (about 0.01), hue 87 to 116. Shadows get darker and never shift hue. Other hues read as foreign to the poster ("some don't fit our visual style"), and greyed hues read as dirty.
- The dark theme is the same drawing in light ink on a black ground, with graphite objects. It is designed, never dimmed.

## Type

- Geist for prose and UI, a mono for readouts, commands and code.
- Two voices at the extremes: a large heading and tiny mono readouts, with the paragraph quiet between them. Hierarchy comes from that gap, so no medium sizes or weights are added.
- Every paragraph is printed in the one ink, never in a muted grey: the poster has one ink. The second tone (the same ink at lower strength) is only for small marks and readouts.
- Section headings are `Heading` in `ui/story.tsx`, shared by every section: Noto Serif Display semibold, a Didone whose heavy stems and hairlines are the reference's two pens, drawn by a type designer. Two lines at one size, the second in its italic, broken where the sentence turns to what the reader gets. Live text, never drawn letterforms. The hero keeps the poster's Geist row heading, since its display voice is the orange wordmark.
- Copy: a title is one sentence that gives a reason the product is good, in Fumadocs' "we" voice. A paragraph is one or two short sentences, about 25 words, on why it matters to the visitor. The figure carries the specifics, so the paragraph never lists what becomes what. Commands and code are always mono.

## Drawing

Every mark is drawn with one of two pens, so a scattered layout still reads as one drawing.

- The fine pen is a 1.5 px hairline. Rules, perforations, frames drawn by their corners, chevrons.
- The heavy pen is a 3 px stroke with round caps, or a solid fill. Emblems, the squiggle under an error.
- Opacity is the second tone: secondary marks are the same ink at lower strength, never a second colour.

## Objects

Parts are DOM boxes measured in the machine's millimetres (`--mm`, with Tailwind spacing at 0.1 mm) and shaded by grayscale light maps (`ui/maps`, baked by `scripts/landing-maps.ts`). The key light comes from the top left, so every shadow falls down and to the right.

- Tiny, precise parts on a minimal surface: seats, hairlines, fasteners on the margin grid, one orange focus. The same parts look like toys when large.
- No text or brand on a body, only thin pictograms. Labels near objects use the mono readout style.
- Real UI lives on the machine's screens: Fumadocs' own components, rendered by the page.

## Stages

A stage card is a product shot: one hero object on a set, seen by a real camera.

- One object per card, posed with real depth: in mid-air, turned and tilted, never flat to the camera. Parts that belong to the object may leave it, such as rows rising off a screen or plates of an exploded stack. Several objects split the focus.
- The set is rendered once in Blender and served as AVIF in `ui/studio`. It is a seamless room whose abstract art is made of light (a pool, a window, slats), and its light is the object's light. No runtime 3D: the browser draws only the object and its live UI.
- A body that never moves at rest is `baked` (`Body` in `ui/stage.tsx`): its side walls and floor shadow are drawn in its set, captured from the page as the browser draws them, and the page draws only its face and what stands on it. Parts that move, such as the plates of an exploded stack, stay live.
- Each set has its own camera, value, light pattern and focus, so the cards vary like one campaign.
- Each scene has one main scroll-in animation that plays its point, and one main click action whose control carries the page's hint (`Hint` in `ui/stage.tsx`: the fine pen draws an orange ring round the control once the point has played, then a tick; it fades once the control is used). Smaller interactive details stay but get no hint.

## Spine band

A narrow band beside each stage carries a second system, set apart from the photograph as a poster's spine is.

- Real metrics, each a number over a tiny label, linked to its source and computed at build time.
- One abstract emblem per section, drawn as one family: a circle form with fill and negative space, one heavy stroke, one hairline. An emblem is a sign of the section's idea, never a UI icon.
- Frames drawn only by their corners, perforations, and chevrons pointing at the stage.

## Layout

- A Swiss grid with rules over columns and an 8 px vertical rhythm. A row is balanced by its own layout: its text block fills most of the card's height, with no decoration crossing empty paper.
- From 768 to 1279 px, the heading and paragraph sit side by side. On phones, everything stacks in reading order. Nothing overflows from 320 to 1920 px.
- Reading order is heading, prose, figure, function.

## Performance

- The page is static: metrics come from the source API at build time, and nothing waits on a request.
- No runtime 3D. Sets and any static 3D are baked as images, and devices are CSS boxes.
- Motion is smooth first: any CSS property may animate if it stays smooth at 60 fps in Chromium, WebKit and Gecko, such as a text path's `startOffset`, a `clip-path` or a dash offset. Transforms and opacity are the cheapest choice, but they aren't the only one.
- A scene's scroll-in plays once on the clock when half of it is in view (an `IntersectionObserver` that disconnects), and its click replays it. A `view()` timeline holds 3D layers at the raster scale they started at, so screen text stays soft. Flat parts without live text may use `animation-timeline: view()`. Without script, and under `prefers-reduced-motion`, the final state shows. Nothing animates at rest.
- Measure a long or looping animation of a repainting property before keeping it: an SVG stroke animated in a loop cost Gecko +256% in a benchmark. Never put `container-type: size` under a transform that changes every frame.
- Images are AVIF within a budget (about 60 to 130 KB for a wide set). Fonts load through `next/font`.
- An image on a device loads with its set (`near` in `ui/stage.tsx`), never with `loading="lazy"`, which WebKit misjudges under 3D transforms. An iframe in a scene undoes the camera's zoom and is scaled instead, since WebKit lays out a zoomed frame's page at the zoomed size.

## Accessibility

- Every control is a real button or link with an accessible name, operable by keyboard, with a visible focus ring.
- Decorative SVG is `aria-hidden`. Hints are `aria-hidden`; the control's name says what it does.

## Showcase

`/showcase` is a sheet of the landing: its head is a full row with its own set, and its catalogue runs on the rows' columns with the spine band continuing down the page's axis between them, held in view as the prints pass. Every print there is framed by its corners, and the band's numbers are the sites' own data, so the catalogue is drawn with the band's system instead of sitting under it as a plain grid.

## Markdown

Each section returns its own Markdown when `asMarkdown()` is true, so `/index.md` reads as the page's text.

## Tools

- `scripts/landing-maps.ts` bakes the materials' light maps. Run it after changing a profile or the light.
- `node ./scripts/landing-sets/index.ts <set> [--preview] [--url=<docs>]` renders a stage set with Blender into `ui/studio/`, from its stage's camera and its object's pose in the code. Run it after changing either, with `--preview` (seconds) to place the light, then without it (under a minute a set).
- A set with a baked body also needs the docs served at `--url` (by default `http://localhost:3000/`) and Chrome on `PATH` or in `CHROME`: it captures the body's walls and shadow from the page and lays them over the render. Run it again after changing such a body's pose, depth, radius or wall colours.
- The render is deterministic: the same code gives the same files. Commit what it writes.
- `node ./scripts/landing-thumbs.ts [url]` bakes the Features pads' thumbnails into `public/landing/features/` from each feature's real preview, in both themes, with the docs served and Chrome on `PATH` or in `CHROME`.
- Run it after changing a feature or its preview. It is deterministic; commit what it writes.
- `node ./scripts/banner.ts` renders the site's banner into `public/banner.png` from `banner()` in `app/og/[...slug]/generate.tsx`, beside the docs pages' Open Graph images that carry the moon as their emblem. The banner is laid out as the poster: the wordmark on the paper, with the moon drawn at cover size in front of it and cropped by the sheet, its orbit and the spine band's parts around it, never the emblem scaled up. Run it after changing the banner; it is deterministic, commit what it writes.

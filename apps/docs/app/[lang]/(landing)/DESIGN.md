# Landing design

The landing is a sheet of the Fumadocs poster: paper, ink, one orange signal and a white docs machine. Every section shows the real product as an object a visitor can operate, and every number, label and mark on the page is real.

Each rule below comes with its reason.

## Vocabulary

Every section after the hero is built from the same parts:

- **Print:** the `Heading`, a short paragraph, and the section's action, closed off from the paragraph by a perforation. The paragraph says what the stage can't show; a section whose stage already shows it has none.
- **Spine band:** real metrics, one emblem of the family in a frame drawn by its corners, perforations and chevrons.
- **Picture:** a product photograph. One white object of the machine's family, posed in 3D on a baked set lit by its own pattern of light. Most rows show a device with live Fumadocs UI on its screen. Others make the feature itself the object, so the page breaks its run of screens without leaving the machines' world: Write plugs a card of the page's MDX into the hero's machine, Details' device is the search dialog, and Proof hangs the real sites as a gallery wall.

A new section varies the arrangement of these parts, the stage's proportion, the camera, the set's light and the object's form. It never brings a new visual world: no flat panel of app UI, no paper prop standing in for the product, no other palette.

## Colour

| Token          | Light                      | Dark (black edition)      | Use                                                                                                |
| -------------- | -------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------- |
| `--paper`      | `#cfcdc6`                  | `#161615`                 | the ground                                                                                         |
| `--ink`        | `#191917`                  | `#e8e6e0`                 | text and every drawn mark                                                                          |
| `--ink-rule`   | the ink                    | the ink, 55% on the paper | the solid rules: a light line on black reads heavier than ink on paper, and louder than the signal |
| `--orange`     | `hsl(41 100% 40%)`         | `#fff383`                 | the signal: the wordmark, the feature in a scene, the main action                                  |
| `--orange-ink` | the signal, 55% with black | the signal                | small text in the signal, AA on the ground and on a screen                                         |
| `--on-orange`  | `#191917`                  | `#191917`                 | text and pictograms on the signal                                                                  |
| `--body`       | `#f1f0ec`                  | `#2a2a28`                 | the machine's grained body                                                                         |

- Orange is a signal, never a ground. In a scene it lies on the feature, never on the device: the eye goes to the signal first, and an orange dial or key made the scenes read as hardware for sale. The UI on a screen keeps its primary in the signal (`--orange-ink`, so its text stays legible), and a row whose point is one change marks only that change, as Generate's new field and the failed check in Write's log do. The hint ring is the one orange a device carries, and only until its control is used.
- The signal is the primary of the docs' framework section (`--framework-color` in `app/global.css`), so the landing and the docs share one primary. The OG images and the banner use its light value.
- Sets and artwork use only the neutral axis between paper and ink: OKLCH chroma at most the paper's (about 0.01), hue 87 to 116. Shadows get darker and never shift hue. Other hues read as foreign to the poster ("some don't fit our visual style"), and greyed hues read as dirty.
- The dark theme is the same drawing in light ink on a black ground, with graphite objects. It is designed, never dimmed.

## Type

- Geist for prose and UI, a mono for readouts, commands and code.
- Two voices at the extremes: a large heading and tiny mono readouts, with the paragraph quiet between them. Hierarchy comes from that gap, so no medium sizes or weights are added. In the hero and the `/showcase` head the object is the large voice, so their heading steps down to about 35 px.
- Every paragraph is printed in the one ink, never in a muted grey: the poster has one ink. The second tone (the same ink at lower strength) is only for small marks and readouts.
- Section headings are `Heading` in `ui/story.tsx`, shared by every section and the hero, as on the banner: Noto Serif Display semibold, a Didone whose heavy stems and hairlines are the reference's two pens, drawn by a type designer. Two lines at one size, the second in its italic, broken where the sentence turns to what the reader gets. Live text, never drawn letterforms. The orange wordmark is the hero's display voice.
- Copy: a title is one sentence that gives a reason the product is good, in Fumadocs' "we" voice. A paragraph is one or two short sentences, about 25 words, on why it matters to the visitor. The figure carries the specifics, so the paragraph never lists what becomes what. Commands and code are always mono.

## Drawing

Every mark is drawn with one of two pens, so a scattered layout still reads as one drawing.

- The fine pen is a 1.5 px hairline. Rules, perforations, frames drawn by their corners, chevrons, the squiggle under an error.
- The heavy pen is a 3 px stroke with round caps, or a solid fill. Emblems, the plates of controls.
- Opacity is the second tone: secondary marks are the same ink at lower strength, never a second colour.

## Objects

Parts are DOM boxes measured in the machine's millimetres (`--mm`, with Tailwind spacing at 0.1 mm) and shaded by grayscale light maps (`ui/maps`, baked by `scripts/landing-maps.ts`). The key light comes from the top left, so every shadow falls down and to the right.

- Tiny, precise parts on a minimal surface: seats, hairlines, fasteners on the margin grid. The same parts look like toys when large.
- Parts take the body's own tone, white on white and graphite on graphite, and read by light and shadow alone. Orange, black or graphite caps are the loudest marks in a picture and pull the eye from the screen.
- A device keeps only the parts that operate or report its row's feature: the control that changes it, and a readout only where it names what the screen doesn't show, such as Generate's schema revision and the change that made it. The body shrinks to them rather than leaving an empty plane. A grille may stay as the family's mark.
- No text or brand on a body, only thin pictograms. Labels near objects use the mono readout style.
- Real UI is Fumadocs' own, rendered by the page. A machine's screen renders the components themselves. A device that is one piece of UI, like Details' search dialog, ports that UI's markup and keeps only the headless hooks of `fumadocs-core`, so the page doesn't load a package's client UI for one picture.

## Hero

The hero is drawn as the banner is: one large object and everything else small, so size alone leads the eye. It reads left to right: the reader learns what Fumadocs is from the print and finds the first action, then tries the machine.

- The machine is the object, and the largest thing on the page: 62% of the grid from 1280 px, beside the print; below that it follows the print, centred at 76 to 84% of the grid on a tablet and across the grid on a phone, with the wordmark at its foot.
- The DOM follows the reading order, so focus runs from the print to the machine. The print's heading is the page's `h1`, as on every page in this style, and the wordmark is hidden from assistive technology as the object's ground.
- Every first view from 360 × 640 to 1024 × 768 holds the heading, the paragraph and the first action.
- Its screen shows the docs as they are: the site's own theme with the section colour as its primary, and from a 1440 px page the full 1280 px layout with its table of contents. Below that, the 768 px layout at 10 px or more; on a phone, a 320 px layout at 11 to 13 px. Its parts are white and its screen's primary is its one orange, so the reader looks at the docs, not the hardware.
- The theme dial, its main control, carries the page's hint (`Hint` in `ui/stage.tsx`), drawn once the machine is in view and gone after the first turn, as each row marks its main control.
- The orange wordmark is set to the machine's width and lies behind its foot, the machine covering the top of its letters. It names the object as its ground and reads last, where the banner sets it, instead of being the first word the reader meets.
- The print is small: the `Heading` at about 35 px (`small`: 22rem of measure, 26rem from 1536 px), a third under a row's, the paragraph in the prose size, and readouts. The gap between the machine and the print is the hero's size contrast.
- From 1280 px the print keeps its own gaps and is centred on the machine's height, wordmark included.
- The strengths are a grid of three, each its row's emblem over a two-line readout broken as a heading is (`headingBreak`), linking down to its row. Two lines at every width keep the three side by side down to 320 px.
- The frameworks band is the banner's: a perforation whose chevrons point right at the machine, the frameworks' emblem (Fumadocs set into the framework under it) in a frame drawn by its corners, the count, and the names. The count is decoration of the band, as on the banner, and each name links to its installation guide.
- The action is the print's footer, after the band: the go plate and the command's copy plate. It comes last because the reader acts after knowing what Fumadocs is.

## Stages

A stage card shows the app through one object on a set, seen by a real camera and framed so the UI is what the reader reads first. The object holds the feature or is the feature, and it is never the thing for sale.

- One object per card, posed with real depth: turned, tilted or seen from above, so its thickness and its shadow show. Two face the camera square on: Proof's wall, as an installation photograph does, and Generate's monitor, since its screen is the subject. The monitor's shadow on the floor still shows its depth. Parts that belong to the object may leave it, such as rows rising off a screen or plates of an exploded stack. Several objects split the focus.
- A card about many things, like Proof's sites, keeps one focus by light instead of by count: the works repeat, and the front one alone stands in the strongest light, so the eye lands there before it counts the rest.
- The row's point is the largest thing in the card (a screen, Write's card and log, Details' dialog), and the text a row is about reads at the card's size: its lines sit at least 15 px apart on screen from a 1280 px page and 14 px on a phone, measured from the first characters of two lines. A row gets there by framing the screen closer, laying the UI out narrower and drawing it larger, or showing only the part that makes its point, as Write's log prints only the example and its failed check.
- The frame is cropped round its object, as Details' and Write's are, so a card is never taller than its object needs. A tall object takes a wider frame that keeps its size on screen, never a portrait card: Agents' reader is framed 690 × 640, and its row sets the band between print and stage like the others.
- On a phone, below 640 px, the card runs edge to edge across the page's gutters with square corners, a photograph printed to the trim. Text laid flat in a card insets 18 px of the 360 px phone frame, the page's 5vw gutter, so it starts on the page's text edge, as Write's log does.
- When a row's point is one piece of UI, it rises off the screen as its own plane, as Features' pane and Start's cards do, or the device is that UI, as Details' search dialog is.
- The set is rendered once in Blender and served as AVIF in `ui/studio`. It is a seamless room or a bare wall whose only art is light (a pool, slats, a band of sun, hard shadows), and its light is the object's light. No runtime 3D: the browser draws only the object and its live UI.
- A body that never moves at rest is `baked` (`Body` in `ui/stage.tsx`): its side walls and floor shadow are drawn in its set, captured from the page as the browser draws them, and the page draws only its face and what stands on it. Parts that move, such as the plates of an exploded stack, stay live. A static object can also be rendered whole in its set, with the page laying only its live parts into it, as Details' slab and Write's machine are. A live part that goes into the render is clipped where the render covers it, as Write's card is at its slot.
- Each set has its own camera, value, light pattern and focus, so the cards vary like one campaign.
- Each scene has one main scroll-in animation that plays its point, and one main click action whose control carries the page's hint (`Hint` in `ui/stage.tsx`: the fine pen draws an orange ring round the control once the point has played, then a tick; it fades once the control is used). Smaller interactive details stay but get no hint.

## Write

Write is a card plugged into a machine. The card is the page's MDX, the machine is the hero's own, lying on its back on the floor, and the build's log prints on the floor below them. A visitor sees the card first, then the log, ending on the failed check.

- The camera looks down 46° at the machine, turned −8°, from close over the card. Only the controls strip, the screen's lower edge and the front wall are in frame, the upper row of keys whole: enough to know the hero's machine by its keys and dial, never the lead. The card is the largest thing in the picture, the log the next. The wide frame is 640 × 600, the tall one 360 × 530.
- The card goes into a slot in the front wall, which faces the camera. Its tongue shows in the slot's mouth as it travels, the wall's shadow lies across its root, its near edge shows its thickness, and its own shadow falls on the floor a few millimetres out, so it reads as standing at the slot's height. Each shadow and edge tone is worked out from the set's key (`light` in `pose.ts`), not set by eye.
- The machine is rendered whole in the set from the hero's measured parts, with the hero's face laid on it (`face` in `pose.ts`). The black edition engraves its dial in black, which the dark set's key loses in the body, so the set lifts those marks to the fader scale's grey. Only the card, its shadows, the light by the slot and the key's pictogram are live.
- The card is white stock in either edition, printed with the real page in the docs' light theme: its title, description and body with the real `Callout`, the code block left to the log. In the dark it stays white stock under a stronger key, never self-lit, and is the brightest thing in the picture.
- One hard key, the hero's own from the face's top left, so the front wall stands in the machine's shade and the card goes from the light into it.
- The light by the slot comes on once the card is seated, in the hero's own lit colour (`--lit`): the machine has taken the page.
- The replay is a key on the face's front margin, over the slot's other end, of the hero's keys' family with a ↺ pictogram. It sits on the face because the wall is in the machine's shade, where a key is lost in the dark edition. Its hit area reaches past its small cap to at least 24 px tall from a 320 px page.
- The log is type on the floor, not UI on a screen. Its header names the page and the code block's line, as a build log does. The example's lines and the check's error follow, all taken from the page and Twoslash's report (`diagnose()`). The example is four short lines, so it prints whole and the error stays at `4:22`.
- Behind the log the floor measures 205 to 225 in the light edition, about the paper's value or lighter, and 27 to 34 in the dark, so the log takes the page's own inks. The ink, the line numbers and the error measure 12.7:1, 5.9:1 and 4.9:1 in the light edition and 12.7:1, 5.6:1 and 13.9:1 in the dark.
- In the wide frame the log is the readout's size on screen, 11 px on a 16 px line, and at most 14 px on the stage, which it reaches at 1280 px with its lines 15.1 px apart. The card's lines sit 15.1 px apart at 1280 px and 17.4 px at 1440 px. In the tall frame the log is 10.5 px. On a phone the log's lines sit 19 px apart at 390 px and 15.6 px at 320 px, the card's 17.7 px and 14.4 px.
- The scroll-in slides the card in over 740 ms and latches its last 1.2 mm by 860 ms, when the light comes on. The log then prints line by line from 960 ms as a terminal does, the error last at 1560 ms, and the hint draws round the key at 2.5 s. Pressing the key plays it all again. Under reduced motion the seated card, the lit light and the whole log show.

## Layers

Layers is the hero's machine taken apart and laid out: the front shell with the hero's face, the main board and the back shell lie face up, stacked, each lower layer stepped to the right of the one above it, seen a little back from straight down through a long lens. The front shell keeps its monitor and controls in frame so the machine is recognised first. Each step is just wide enough to uncover the seat it holds, the search chip's socket on the board and the content card's bay in the back shell, so the rest of each layer stays under the one above. The spares lie on the floor in front of the stack, each family centred on its seat's column. A visitor sees the machine opened, then which part each layer runs, then the parts that could replace it.

- Everything is square to the frame and spaced evenly: no turn, the layers' edges parallel to the frame's, one gap between the spares and between the row and the stack.
- The stack reads through its edges and light: each layer's front edge sits above the next, and a key from the front left throws a band under each step and the stack's shadow behind it, away from the spares.
- What a step reveals is built out like real hardware in the hero's language, and says what that layer runs: the board is the core, with its heat sink, memory, power stage and header round the socket; the back shell holds the content, with the reader's flex, ribs, screw bosses, vents and a label round the bay. The detail runs in a column under each seat and stays darker and finer than the parts, so it leads to the seats instead of competing with them.
- Text is printed on the objects, never laid over the picture: each part carries its maker's mark and name, and a silkscreen word by each seat's light names what the seat takes. The parts are the controls; a spare lifts under the pointer and under focus.
- A swap is an exchange of under a second that moves square to the frame one leg at a time, resting for an instant at each corner: the chosen part rises off the floor, slides along the row, slides onto its layer and sets into its seat, while the seated one comes out above it and lands where the chosen one lay.
- The phone keeps the machine's controls in frame and lays the spares in two rows, chips then cards.

## Details

Details is the search dialog made a machine: one slab of the family's body with three seats milled into it, the field, the results and a pocket for the hotkey. A visitor sees the answer first, then the query that found it, then the hotkey that runs the search again. The field is a working search box over the docs.

- The slab has only the parts a search dialog has, so it reads as search with the heading covered: a field with the magnifier and the query, results under it with their matches marked, and ⌘K. It has no cursors, rails or frames round the dialog, which read as hardware.
- The slab is the set's image: its chamfers, the two seats and the pocket (`device` in `pose.ts`, read by the set script). The page lays the live parts in them through the same pose: the field and the results port the markup of the docs' search dialog rather than importing its client UI, and the caps are the real `hotKey`, side by side in one pocket as one chord.
- Before anyone types, the device shows a designed search for `hide prefix` in the shape of live results. Typing searches the docs as the dialog does, and the results replace it as they arrive. An empty field leaves the tray empty, and a search without results says so in one quiet line. More results than fit scroll in the tray, without a scrollbar: ↓ and ↑ bring the active one into view.
- The answer is marked as the dialog marks it, as its active result with the docs' own selection fill. ↓ and ↑ in the field and the pointer move the selection, and Enter or a click opens its page.
- The live parts carry the set's light: the script bakes the light on the seats' floors into one map of the face (`details-face-*.webp`), which multiplies their colours.
- The slab lies face up on the floor, turned 20° on the diagonal, and the camera looks down 62° from over it, so the face is nearly square to the lens and its thickness and shadow still show. It is the page's only oblique overhead: the slab is turned on the diagonal so its thickness shows, while Layers looks down at a stack square to the frame. Agents above it floats a reader at 40° in a frame cropped round it, Proof below faces a wall square on, so the three read as different photographs. The wide frame is 640 × 440, a landscape under Agents' near-square 690 × 640.
- The set is floor only, lit by the sun through a window out of frame (`light` and `window` in `pose.ts`) from the upper left. Its patch lies round the whole slab, its edges on a steeper diagonal than the slab's, so the shade takes two opposite corners of the frame as the dark anchors and never crosses the UI. The slab's own hard shadow falls in the patch, down and to the right.
- In the light edition the slab measures about 246, the sunlit floor 216, the shade 151, and the set's median 216. In the dark edition the graphite slab measures 63 with its chamfers up to 117, the sunlit floor 57, and the shade under 5. The sun lights the face evenly, so the face's map leaves the live parts at their own colours.
- The set's light dims the dialog's small muted labels below AA, so the table's header takes the foreground. All text measures at least 4.7:1 from 320 to 1440 px in both editions.
- The results are drawn at 1.2 times the dialog's size. Their lines sit 16.8 px apart on screen at 1280 px, 19.3 px at 1440, 18.4 px at 390 and 15.1 px at 320.
- The scroll-in types the query into the field, then the results rise into the tray, the answer landing as the active row. Live results come in without it. The hotkey's caps carry the hint and press as one chord: pressing them brings back the designed search and plays the scroll-in again.
- The phone's frame is 470 × 520 under the same camera, the slab turned 12° so it fits the narrower frame, after the print.

## Generate

Generate is a monitor facing the camera square on, its screen the real OpenAPI page of one endpoint. A visitor sees an API page first, then that it works (the schema opens, the playground runs), then that it follows the spec: a field lands in `openapi.json` and the page draws it in both places it shows.

- The screen renders `fumadocs-openapi`'s page from `openapi.json`, a trimmed copy of Scalar's Galaxy API, laid out with `renderOperationLayout`: the endpoint bar and the response's Schema UI on the left, the example request and response on the right. Parameters and other operations are left out, since they add text and no point. The schema's root stays short enough for a phone's screen.
- The playground is the page's own dialog. Try in Playground opens it on the screen, and Send goes through `/api/proxy` to the real API, which returns the planet the example shows.
- The monitor is about 3:2, centred in the panorama with the set around it: the screen in a 16 px margin, and a chin under it with the readout, the key beside it and the grille. The phone's monitor is the same face, upright. It leans back as far as the camera looks down, so its screen is flat to the lens. A soft key from the upper left and the sweep wall make it a photograph.
- The page is laid out 882 px wide, the narrowest that keeps the schema beside a whole cURL line, and drawn at 0.82 with code lines at 1.5. The schema's filter stacks under its breadcrumbs. The example's lines sit 15.1 px apart at 1280 px and 17.0 px at 1440. On a phone the screen holds the endpoint bar and the schema, 392 px wide at 0.754, their lines 19.2 px apart at 390 px and 15.8 px at 320.
- The page's primary is the ink, so orange marks only the field: its schema row and its key in the example, through the CSS Custom Highlight API so the page's markup stays its own. The readout names the file, its revision and the change that made it (`+temperature`), which the screen doesn't show, so the key's plus or minus beside it reads as the next change.
- The screen is off until the card is seen, and wakes as the page draws on it. The scroll-in renders the parts in (`move.render`), opens `physicalProperties` as a reader would, then lands the field. Each card keeps its frame, and its content draws again from the field's line down. The schema opens only while its card is whole in view, since the page scrolls an opened schema into view. The demo stops at the visitor's first pointer, key or focus on the card, and never moves focus or scrolls.
- The key removes the field and adds it back. A removal mirrors the landing: the content goes up to the field's line, the revision commits, and the lines left below it draw in.
- Without script the screen stays off. With reduced motion it opens the schema at once, the screen is on and nothing moves.
- The API page's code loads once the monitor nears the viewport.

## Proof

Proof is a gallery wall seen square on, as an installation photograph: the featured sites from `lib/showcases.ts` hang as prints, the front one under the strongest light, its neighbours cropped by the card's edges, the floor in frame. The reader sees the front site first (a real site, legible), then the works either side (more teams), then the wall label that names the front site and the key that hangs the next one.

- The gallery is made of the machines' materials: each print lies in a seat milled into a plate of the bead-blasted body (graphite in the dark edition), its edge chamfered to catch the light, standing off the wall on standoffs whose caps sit on the margin grid. The label is a plate of the same body with the mono readout and the `Key`. The room is a seamless set with a polished floor. Nothing on the plates operates, so no work reads as a device.
- The light follows museum practice: an accent at 30° off the wall's plane on every work, aimed a quarter of the plate below its centre so its hot spot is the work and its arch on the wall above, the front one three times its neighbours'. Measured on the set, the front plate is the brightest surface, the neighbours' about 1:3.5 below it in the light edition and 1:4.5 to 1:6 in the dark, and the dark corners stay above the paper.
- The wall faces the camera, so the live parts are flat: each print is the site's screenshot in a rect the set's camera puts it in (`hang` in `pose.ts`, read by the set script), under one overlay the set renders with it. The prints rendered white and black give the light's falloff and the paper's sheen, so the live screenshot carries the set's light; the overlay is a second background of the print, clipped with it.
- The phone has its own frame: the front work, slivers of its neighbours, the label under it and the floor, after the heading.
- The scroll-in prints the works into their seats, the front one first (`move.render`). The key hangs the next site and plays it again. The whole label presses it, since the key alone is small on a phone.
- The set stays neutral; the only colour in the picture is the sites' own and the hint.

## Spine band

A narrow band beside each stage carries a second system, set apart from the photograph as a poster's spine is.

- Real metrics, each a number over a tiny label, linked to its source and computed at build time.
- One abstract emblem per section, drawn as one family: a circle form with fill and negative space, one heavy stroke, one hairline. An emblem is a sign of the section's idea, never a UI icon.
- Frames drawn only by their corners, perforations, and chevrons pointing at the stage.
- In a print the band is the hero's compact one (`Band` in `ui/story.tsx`): a perforation, the emblem in a 64 px frame, and what it counts beside it: counts alone centred on the frame by their ink, a list starting with its cap on the frame's top line, as the hero's names. A band is never taller than what it says, so a head's band carries no anchor or marks.
- Below `xl` a row's band is the compact one too: its sign folds to the 64 px frame, without its anchor, marks and chevrons, with the counts beside it. A panorama keeps the frame on its axis, the counts before it and its action after it. From `xl` the band runs down the page's axis and costs the rows no height, so it keeps the full sign.

## Controls

A control is a plate printed with the heavy pen (`Plate` in `ui/story.tsx`): a solid fill with its label cut out of it. A plate reads as pressable from the page's own drawing, with no web chrome, and stays a fine printed detail beside what it closes.

- The signal fills each footer's first action, so every row carries the primary colour where the reader acts; other plates print in ink at the second tone (ink at 12% over the paper).
- A footer's or the band's control is set between the paragraph and the readouts, as the navbar's controls are: 13 px, weight 400, in a 28 px plate. A link inside a readout caption takes the readout's 11 px in a 20 px plate, with a 24 px hit area.
- The form says the job. A go plate (`Go`) is cut to a point toward where it leads, at the chevrons' right angle. A copy plate (`Command`) lies on the sheet it copies to, drawn by the fine pen in the second tone where the page's light casts it; copied, the sheet prints solid. Search shows its shortcut in the second tone.
- A label names its destination with the name the site uses for it. Commands and file names are mono, at the plate's size.
- A drawing that already links its parts, like the Features orbit whose moons are links, takes no plate.
- The corners take the heavy pen's round join, 1.5 px.
- A plate never moves: hover deepens an ink plate and shows the band's chevron ahead of a go plate, pressing darkens it, and focus draws the orange ring round its shape, the point included. The machines' keys and the scenes' parts are objects, not plates, and keep their travel.

## Layout

- A Swiss grid and an 8 px vertical rhythm. A solid rule (`--rule` wide, in `--ink-rule`) does one job each time: it separates a section from the one before, or tops a column or group whose title is a readout. The first section's heading takes none, since the navbar's edge already runs over it, and a group whose heading is large enough to mark its start takes none. A row is balanced by its own layout: its text block fills most of the card's height, with no decoration crossing empty paper.
- The paragraph sits under its heading at every width, so the two read as one group; set apart in the next column, it read as a second, unrelated block. On phones, everything stacks in reading order. Nothing overflows from 320 to 1920 px.
- In a row, reading order is heading, prose, figure, function. The hero and each page's head read left to right too: the print first, its object after it, beside it from the width it fits, with the print centred on the object's height.
- A print may carry a legend under its paragraph when the stage's parts need names, as Layers names its three plates. It is drawn with the pens and set in readouts.
- A paragraph is closed from its action by a perforation, as the band's closes a head: a tear line one step below the section's solid rule, the action under it as the stub. From `xl` the print draws it with the band's chevrons pointing at the band, as the hero's band points at the machine; below `xl` the band stands between the text and the action, so its own perforation does the job. An action under a legend or a heading alone follows on space.
- Start's command carries what it creates: the template's files hang from its plate by the fine pen and follow the template on the device, so the action and its result read as one unit.
- From `lg` a row's print and its compact band share one column beside the card, the band between the text and the action as in the hero; from `xl` the band takes its own column on the page's axis.

## Performance

- The page is static: metrics come from the source API at build time, and nothing waits on a request.
- No runtime 3D. Sets and any static 3D are baked as images, and devices are CSS boxes.
- Motion is smooth first: any CSS property may animate if it stays smooth at 60 fps in Chromium, WebKit and Gecko, such as a text path's `startOffset`, a `clip-path` or a dash offset. Transforms and opacity are the cheapest choice, but they aren't the only one. A move that plays while the page scrolls animates only what Chromium runs off the main thread (transforms, opacity, `clip-path`): a mask or a custom property repaints on the main thread every frame, and a budget phone drops those frames. Chromium runs a `clip-path` animation off the main thread only when its keyframes give both ends: with only a `from`, it runs the whole animation on the main thread, the transforms in it included.
- A scene's scroll-in plays once on the clock when half of it is in view (an `IntersectionObserver` that disconnects), and its click replays it. A `view()` timeline holds 3D layers at the raster scale they started at, so screen text stays soft. Flat parts without live text may use `animation-timeline: view()`. Without script, and under `prefers-reduced-motion`, the final state shows. Nothing animates at rest.
- Measure a long or looping animation of a repainting property before keeping it: an SVG stroke animated in a loop cost Gecko +256% in a benchmark. Never put `container-type: size` under a transform that changes every frame.
- Images are AVIF within a budget (about 60 to 130 KB for a wide set). Fonts load through `next/font`.
- An image on a device loads with its set (`near` in `ui/stage.tsx`), never with `loading="lazy"`, which WebKit misjudges under 3D transforms. An iframe in a scene undoes the camera's zoom and is scaled instead, since WebKit lays out a zoomed frame's page at the zoomed size.

## Accessibility

- Every control is a real button or link with an accessible name, operable by keyboard, with a visible focus ring.
- Decorative SVG is `aria-hidden`. Hints are `aria-hidden`; the control's name says what it does.

## Showcase

`/showcase` is a sheet of the landing: its head follows the hero, and its catalogue runs on the rows' columns with the spine band continuing down the page's axis between them from `xl`, held in view as the prints pass. Every print there is framed by its corners, and the band's numbers are the sites' own data, so the catalogue is drawn with the band's system instead of sitting under it as a plain grid.

- The head follows the hero's order: the print first, with the heading at the hero's size, the band, and "Suggest your site" as its footer, and the viewer after it, beside it from 768 px.
- The band is the hero's compact one, its chevrons pointing at the viewer, with the counts of sites and blogs.
- Each list opens with a rule and a readout heading: Vercel's SDKs, the sites, the blogs. The sites without a screenshot start a row of their own, since one beside a screenshot has empty paper above its name. The blogs are listed without screenshots, as one screenshot left the other blogs' slots empty.

## Markdown

Each section returns its own Markdown when `asMarkdown()` is true, so `/index.md` reads as the page's text.

## Tools

- `scripts/landing-maps.ts` bakes the materials' light maps. Run it after changing a profile or the light.
- `node ./scripts/landing-sets/index.ts <set> [--preview] [--url=<docs>]` renders a stage set with Blender into `ui/studio/`, from its stage's camera and its object's pose in the code. Run it after changing either, with `--preview` (seconds) to place the light, then without it (under a minute a set).
- A set with a baked body also needs the docs served at `--url` (by default `http://localhost:3000/`) and Chrome on `PATH` or in `CHROME`: it captures the body's walls and shadow from the page and lays them over the render. Run it again after changing such a body's pose, depth, radius or wall colours.
- The proof set also writes `proof-prints-<frame>-<theme>.webp`, the light over its live prints, from two more renders with the prints white and black.
- The render is deterministic: the same code gives the same files. Commit what it writes.
- `node ./scripts/landing-thumbs.ts [url]` bakes the Features pads' thumbnails into `public/landing/features/` from each feature's real preview, in both themes, with the docs served and Chrome on `PATH` or in `CHROME`.
- Run it after changing a feature or its preview. It is deterministic; commit what it writes.
- `node ./scripts/banner.ts` renders the site's banner into `public/banner.png` from `banner()` in `app/og/[...slug]/generate.tsx`, beside the docs pages' Open Graph images that carry the moon as their emblem. The banner is laid out as the poster: the wordmark on the paper, with the moon drawn at cover size in front of it and cropped by the sheet, its orbit and the spine band's parts around it, never the emblem scaled up. Run it after changing the banner; it is deterministic, commit what it writes.

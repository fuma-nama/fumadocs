## @fumadocs/radix-ui@17.0.8

### Align wrapped button labels to the start

- Labels that wrap onto several lines in Glass sidebar folders, `Files` folders and the inline table of contents trigger are now aligned to the start (left in LTR, right in RTL) instead of centered.

## @fumadocs/radix-ui@17.0.5

### Fix the page URL of "Open in ChatGPT"

- The AI links under "Open" have the URL of the current page after you navigate to it, not the one of the page before.

### Keep the names of `Steps` in Markdown

- Imported `Steps` and `Step` components keep their names in the Markdown for agents.

### Fix callout colors and the scroll position of Flux

- Callouts use `--color-fd-info` and their other colors when you set them in `@theme`.
- Pages in the Flux layout no longer open scrolled down on small screens.

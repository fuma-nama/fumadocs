---
packages:
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
---

### Image viewer on ramka

- `ImageZoom` and `Lightbox` open a new viewer built on [ramka](https://ramka.dev), with zoom controls, captions and thumbnails.
- Zoom in with a double click, pinch or the `+`/`-` keys, and swipe down to close on touch screens.
- Deprecated the `rmiz` prop of `ImageZoom`, it has no effect.

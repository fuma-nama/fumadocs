## @fumari/image-size@0.1.4

### Report the ICO variant with the largest area

- `imageSize` no longer reports a wide but short ICO variant over a larger square variant.

## @fumari/image-size@0.1.3

### Read the size of SVG images with comments or spaced attributes

- Elements in a comment before `<svg>` are no longer taken for the root element.
- Attributes of `<svg>` can have `>` in values and spaces around `=`.

### Read the size of more SVG images

- A `viewBox` can separate its values with commas, several spaces or line breaks, like `0,0,100,50`.
- Attributes like `data-height` or `data-viewBox` are no longer read as the size, and an empty `width` or `height` falls back to the `viewBox`.

## @fumari/image-size@0.1.2

### Read the size of large WebP images

- Images over 512 KB no longer fail with `unrecognized file format`.

## @fumari/image-size@0.1.1

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## @fumari/image-size@0.1.0

### Introduce `@fumari/image-size`, replacing `image-size` in `remarkImage`

A fork of [probe-image-size](https://github.com/nodeca/probe-image-size) with no dependencies of its own.

```ts
import { probe, imageSize } from '@fumari/image-size';

await probe('./public/banner.png'); // { width: 1200, height: 630, type: 'png', mime: 'image/png' }
await probe('https://example.com/banner.png', { timeout: 5000 });

imageSize(bytes); // the same result, or `null`
```

`remarkImage` now uses it in both `fumadocs-core` and `@fumadocs/satteri`. Remote images are no longer downloaded in full just to be measured, and redirects are followed. Sizes are always in pixels, so an SVG sized in `em` or `pt` is converted instead of being skipped. Remote requests also time out after 30 seconds by default.

One behaviour difference worth knowing: the supported formats are avif/heic/heif, bmp, gif, ico, jpeg, png, psd, svg, tiff and webp. Sizes for jxl, tga, pnm, dds, icns, cur, ktx and jp2 can no longer be resolved and go through `onError` instead.

Sequential scanning stops after 512 KB, but that never loses an image: the one format that stores its dimensions past that point — TIFF with a trailing IFD — is resolved by following the header's pointer with a targeted read, using an HTTP `Range` request for remote files (and skipping through the body when the server ignores ranges).

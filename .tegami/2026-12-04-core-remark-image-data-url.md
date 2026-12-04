---
packages:
  'fumadocs-core': patch
---

### Leave data URL images untouched in `remarkImage`

An image like `![dot](data:image/png;base64,...)` was resolved as a relative file, so `remarkImage` added an import of `./data:image/png;base64,...` that the bundler could not resolve. Data URL images are now left as they are.

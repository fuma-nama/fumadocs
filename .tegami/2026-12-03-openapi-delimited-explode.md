---
packages:
  'fumadocs-openapi': patch
---

### Join `spaceDelimited` and `pipeDelimited` query parameters by default

A query parameter with `style: spaceDelimited` or `pipeDelimited` and no `explode` is now sent as `id=3 4 5` or `id=3|4|5`, since `explode` only defaults to `true` for the `form` style. Before, it was sent as `id=3&id=4&id=5`. A non-exploded object parameter of these styles is now joined with `|` or a space as well, instead of a comma.

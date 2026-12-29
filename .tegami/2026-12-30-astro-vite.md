---
packages:
  'npm:@fumadocs/astro': patch
  'npm:@fumadocs/cli': patch
---

### Load the content of Astro sites with Factory again

- Astro 7.5.2 moved a generated file, so `factory check` failed with "Unexpected error while rendering". Update `@fumadocs/astro` and replace `factory.vite.ts` with `export { default } from '@fumadocs/astro/vite'`.

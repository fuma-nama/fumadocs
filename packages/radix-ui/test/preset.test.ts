import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';

// postcss-import, which Vite runs before the PostCSS plugins of the app, drops an `@import` that follows another rule
test.each([
  ['Radix UI', '../css/preset.css'],
  ['Radix UI (legacy)', '../css/preset-legacy.css'],
  ['Base UI', '../../base-ui/css/preset.css'],
])('%s: the preset imports come before every other rule', async (_, file) => {
  const css = await readFile(new URL(file, import.meta.url), 'utf8');
  const rules = css.match(/^@[\w-]+/gm) ?? [];
  const imports = rules.filter((rule) => rule === '@import');

  expect(imports.length).toBeGreaterThan(0);
  expect(rules.slice(0, imports.length)).toEqual(imports);
});

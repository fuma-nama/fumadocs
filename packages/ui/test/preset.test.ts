import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';

// postcss-import, which Vite runs before the PostCSS plugins of the app, drops an `@import` that follows another rule
test('the preset imports come before every other rule', async () => {
  const css = await readFile(new URL('../css/preset.css', import.meta.url), 'utf8');
  const rules = css.match(/^@[\w-]+/gm) ?? [];
  const imports = rules.filter((rule) => rule === '@import');

  expect(imports.length).toBeGreaterThan(0);
  expect(rules.slice(0, imports.length)).toEqual(imports);
});

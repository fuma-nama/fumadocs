import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Projects install this package as `fumadocs-ui`, importing that name would resolve to itself.
const name = '@fumadocs/ui';
const ui = path.resolve(import.meta.dirname, '../ui');
const out = path.resolve(import.meta.dirname, 'dist');
const { exports } = JSON.parse(await readFile(path.join(ui, 'package.json'), 'utf8')) as {
  exports: Record<string, string | { import: string }>;
};

await mkdir(path.join(out, 'css'), { recursive: true });
await writeFile(path.join(out, 'style.css'), `@import '${name}/style.css';\n`);

for (const file of await readdir(path.join(ui, 'css'))) {
  if (file.endsWith('.css'))
    await writeFile(path.join(out, 'css', file), `@import '${name}/css/${file}';\n`);
}

for (const [key, value] of Object.entries(exports)) {
  const target = typeof value === 'string' ? value : value.import;
  if (!target.endsWith('.js')) continue;

  const id = `${name}/${key.slice(2)}`;
  const code = await readFile(path.join(ui, target), 'utf8');
  let content = `export * from '${id}';\n`;
  if (/\bexport default\b|\bas default\b/.test(code))
    content += `export { default } from '${id}';\n`;

  const file = path.join(out, key.slice(2));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.js`, content);
  await writeFile(`${file}.d.ts`, content);
}

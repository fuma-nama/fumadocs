import { expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getDefaultConfig, loadConfig } from '@/config';
import { rewriteLayoutImports } from '@/commands/customise';

test('config: align with shadcn aliases', async () => {
  const config = await getDefaultConfig(path.join(__dirname, 'fixtures/shadcn'));
  expect(config.aliases).toMatchInlineSnapshot(`
    {
      "componentsDir": "./components",
      "cssDir": "./styles",
      "layoutDir": "./layouts",
      "libDir": "./lib",
      "uiDir": "./ui",
      "utils": "./lib/utils",
    }
  `);
});

test('config: detect the framework and UI library', async () => {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-cli-'));
  await fs.writeFile(path.join(cwd, 'package.json'), '{}');
  await expect(getDefaultConfig(cwd)).rejects.toThrow('No supported framework');

  await fs.writeFile(
    path.join(cwd, 'package.json'),
    '{"dependencies":{"next":"*","fumadocs-ui":"^17.0.0"}}',
  );
  expect(await getDefaultConfig(cwd)).toMatchObject({ framework: 'next', uiLibrary: 'base-ui' });

  await fs.writeFile(
    path.join(cwd, 'package.json'),
    '{"dependencies":{"next":"*","fumadocs-ui":"npm:@fumadocs/radix-ui@^17.0.0"}}',
  );
  expect(await getDefaultConfig(cwd)).toMatchObject({ uiLibrary: 'radix-ui' });

  await fs.writeFile(
    path.join(cwd, 'package.json'),
    '{"dependencies":{"next":"*","fumadocs-ui":"^16.20.6"}}',
  );
  expect(await getDefaultConfig(cwd)).toMatchObject({ uiLibrary: 'radix-ui' });

  await fs.writeFile(
    path.join(cwd, 'package.json'),
    '{"dependencies":{"next":"*","fumadocs-ui":"npm:@fumadocs/base-ui@^16.20.6"}}',
  );
  expect(await getDefaultConfig(cwd)).toMatchObject({ uiLibrary: 'base-ui' });
});

test('config: Fumapress sites are Waku or Astro apps', async () => {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-cli-'));
  await fs.writeFile(path.join(cwd, 'press.config.tsx'), '');
  expect(await getDefaultConfig(cwd)).toMatchObject({ framework: 'waku' });
  await fs.writeFile(path.join(cwd, 'astro.config.mjs'), '');
  expect(await getDefaultConfig(cwd)).toMatchObject({ framework: 'astro' });
});

test('config: only a missing cli.json uses the defaults', async () => {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-cli-'));
  await fs.writeFile(path.join(cwd, 'package.json'), '{"dependencies":{"next":"*"}}');
  expect(await loadConfig(undefined, cwd)).toEqual(await getDefaultConfig(cwd));
  await fs.writeFile(path.join(cwd, 'cli.json'), '');
  await expect(loadConfig(undefined, cwd)).rejects.toThrow('cli.json');
  await fs.rm(path.join(cwd, 'cli.json'));
  await fs.mkdir(path.join(cwd, 'cli.json'));
  await expect(loadConfig(undefined, cwd)).rejects.toMatchObject({ code: 'EISDIR' });
});

test('customise: rewrite layout imports of route files', async () => {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-cli-'));
  const file = path.join(cwd, 'app/(docs)/layout.tsx');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(path.join(cwd, 'package.json'), '{"dependencies":{"next":"*"}}');
  await fs.writeFile(
    file,
    "import { DocsLayout } from 'fumadocs-ui/layouts/docs';\nimport { baseOptions } from '@/lib/layout.shared';\n",
  );
  const config = await getDefaultConfig(cwd);
  const prev = process.cwd();
  process.chdir(cwd);
  const updated = await rewriteLayoutImports(
    config,
    new Map([['fumadocs-ui/layouts/docs', '@/layouts/docs']]),
  ).finally(() => process.chdir(prev));
  expect(updated).toEqual(['app/(docs)/layout.tsx']);
  expect(await fs.readFile(file, 'utf-8')).toBe(
    "import { DocsLayout } from '@/layouts/docs';\nimport { baseOptions } from '@/lib/layout.shared';\n",
  );
});

test('customise: rewrite layout imports of React components on Astro', async () => {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-cli-'));
  const file = path.join(cwd, 'src/components/docs.tsx');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(path.join(cwd, 'package.json'), '{"dependencies":{"astro":"*"}}');
  await fs.writeFile(path.join(cwd, 'astro.config.mjs'), 'export default {};');
  await fs.writeFile(file, "import { DocsLayout } from 'fumadocs-ui/layouts/docs';\n");
  const prev = process.cwd();
  process.chdir(cwd);
  const updated = await getDefaultConfig(cwd)
    .then((config) =>
      rewriteLayoutImports(config, new Map([['fumadocs-ui/layouts/docs', '@/layouts/docs']])),
    )
    .finally(() => process.chdir(prev));
  expect(updated).toEqual(['src/components/docs.tsx']);
  expect(await fs.readFile(file, 'utf-8')).toBe("import { DocsLayout } from '@/layouts/docs';\n");
});

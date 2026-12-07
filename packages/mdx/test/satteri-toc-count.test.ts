import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import { expect, test } from 'vitest';
import type { DocCollectionItem } from '@/macro/eval';
import { createCore } from '@/core';
import { buildMDX } from '@/loaders/mdx/build';
import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins/rehype-code';

const baseDir = path.dirname(fileURLToPath(import.meta.url));

test('satteri exports toc once', async () => {
  const core = createCore({
    configPath: 'source.config.ts',
    environment: 'test',
    outDir: '.source',
  });

  const collection: DocCollectionItem = {
    name: 'docs',
    cwd: process.cwd(),
    compiler: 'satteri',
    dir: baseDir,
    satteriOptions: {
      rehypeCodeOptions: {
        inline: 'tailing-curly-colon',
        themes: { light: 'catppuccin-latte', dark: 'catppuccin-mocha' },
        transformers: [...(rehypeCodeDefaultOptions.transformers ?? [])],
      },
    },
    postprocess: { includeProcessedMarkdown: true },
  };

  await core.init({ config: {} });

  const compiled = await buildMDX(core, collection, {
    filePath: path.join(baseDir, 'satteri-toc-count.mdx'),
    source: '# One\n\n## Two',
    isDevelopment: false,
  });

  expect(compiled.code.match(/export const toc/g)).toHaveLength(1);
});

test('tabbed code blocks become CodeBlockTabs', async () => {
  const core = createCore({
    configPath: 'source.config.ts',
    environment: 'test',
    outDir: '.source',
  });

  const collection: DocCollectionItem = {
    name: 'blog',
    cwd: process.cwd(),
    compiler: 'satteri',
    dir: baseDir,
    satteriOptions: {
      rehypeCodeOptions: false,
      remarkCodeTabOptions: { parseMdx: true },
    },
    postprocess: { includeProcessedMarkdown: true },
  };

  await core.init({ config: {} });

  const compiled = await buildMDX(core, collection, {
    filePath: path.join(baseDir, 'tab-test.mdx'),
    source: '```txt tab="Server"\na\n```\n\n```txt tab="Client"\nb\n```',
    isDevelopment: false,
  });

  expect(compiled.code).toContain('CodeBlockTabs');
  expect(compiled.code).not.toMatch(/_jsx\(Tab,/);
});

test('includeProcessedMarkdown exports _markdown', async () => {
  const core = createCore({
    configPath: 'source.config.ts',
    environment: 'test',
    outDir: '.source',
  });

  const collection: DocCollectionItem = {
    name: 'docs',
    cwd: process.cwd(),
    compiler: 'satteri',
    dir: baseDir,
    postprocess: { includeProcessedMarkdown: true },
    satteriOptions: { rehypeCodeOptions: false },
  };

  await core.init({ config: {} });

  const compiled = await buildMDX(core, collection, {
    filePath: path.join(baseDir, 'llms-test.mdx'),
    source: '# Hello\n\nWorld',
    isDevelopment: false,
  });

  expect(compiled.code).toContain('export function _markdown(props)');
});

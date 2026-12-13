import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { resolveImageSrc } from '../src/image-resolver';
import { markdownToHtml } from '../src/markdown-to-html';

test('resolves percent-encoded image paths', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-epub-'));
  const file = path.join(dir, 'my image.png');
  await fs.writeFile(file, '');

  expect(resolveImageSrc('my%20image.png', dir, dir)).toBe(pathToFileURL(file).href);
  expect(resolveImageSrc('/my%20image.png', dir, dir)).toBe(pathToFileURL(file).href);
  expect(resolveImageSrc('my%20image.png?v=2', dir, dir)).toBe(pathToFileURL(file).href);
  expect(resolveImageSrc('/my%20image.png#dark', dir, dir)).toBe(pathToFileURL(file).href);
  expect(resolveImageSrc('?v=2', dir, dir)).toBeUndefined();
  expect(resolveImageSrc('#dark', dir, dir)).toBeUndefined();

  await fs.rm(dir, { recursive: true });
});

test('resolves inline and reference-style images in chapters', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-epub-'));
  const file = path.join(dir, 'my image.png');
  await fs.writeFile(file, '');

  const html = await markdownToHtml(
    '![a](my%20image.png?v=2) ![b][img]\n\n[img]: my%20image.png?v=2',
    dir,
    dir,
  );
  expect(html.split(`src="${pathToFileURL(file).href}"`)).toHaveLength(3);

  await fs.rm(dir, { recursive: true });
});

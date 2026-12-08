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

  await fs.rm(dir, { recursive: true });
});

test('resolves reference images without rewriting links that share the definition', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-epub-'));
  const image = path.join(dir, 'my image.png');

  try {
    await fs.writeFile(image, '');
    const html = await markdownToHtml(
      '![Preview][Photo]\n\n[Open image][Photo]\n\n[photo]: my%20image.png "Example"',
      dir,
      dir,
    );

    expect(html).toContain(
      `<img src="${pathToFileURL(image).href}" alt="Preview" title="Example">`,
    );
    expect(html).toContain('<a href="my%20image.png" title="Example">Open image</a>');
  } finally {
    await fs.rm(dir, { recursive: true });
  }
});

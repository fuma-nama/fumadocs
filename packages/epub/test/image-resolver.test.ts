import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { resolveImageSrc } from '../src/image-resolver';

test('resolves percent-encoded image paths', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fumadocs-epub-'));
  const file = path.join(dir, 'my image.png');
  await fs.writeFile(file, '');

  expect(resolveImageSrc('my%20image.png', dir, dir)).toBe(pathToFileURL(file).href);
  expect(resolveImageSrc('/my%20image.png', dir, dir)).toBe(pathToFileURL(file).href);
  expect(resolveImageSrc('my image.png', dir, dir)).toBe(pathToFileURL(file).href);

  await fs.rm(dir, { recursive: true });
});

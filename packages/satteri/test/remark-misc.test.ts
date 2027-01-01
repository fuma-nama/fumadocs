import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { compileMdx } from '@/compile';
import { applySatteriPreset } from '@/preset';
import { remarkMdxMermaid } from '@/remark-mdx-mermaid';
import { remarkBlockId } from '@/remark-block-id';
import { remarkImage, type RemarkImageOptions } from '@/remark-image';
import type { MdastPluginInput } from 'satteri';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

async function compile(source: string, plugins: MdastPluginInput[], filePath = '/test.mdx') {
  const options = await applySatteriPreset({
    preset: 'minimal',
    mdastPlugins: plugins,
  })('bundler');

  return compileMdx({ source, filePath, options });
}

describe('remark-mdx-mermaid', () => {
  it('converts mermaid code blocks into Mermaid components', async () => {
    const { code } = await compile('```mermaid\ngraph TD; A-->B;\n```', [remarkMdxMermaid()]);

    expect(code).toContain('Mermaid');
    expect(code).toContain('chart: "graph TD; A-->B;"');
  });

  it('ignores other code blocks', async () => {
    const { code } = await compile('```js\nconst a = 1\n```', [remarkMdxMermaid()]);

    expect(code).not.toContain('Mermaid');
  });
});

describe('remark-block-id', () => {
  it('assigns deterministic ids to block nodes', async () => {
    const first = await compile('some paragraph', [remarkBlockId()]);
    const second = await compile('some paragraph', [remarkBlockId()]);

    const id = /id: "([^"]+)"/.exec(first.code)?.[1];
    expect(id).toBeDefined();
    expect(second.code).toContain(`id: "${id}"`);
    expect(first.code).toContain('"data-block": "default"');
  });

  it('keeps existing ids and supports custom generators', async () => {
    const { code } = await compile('hello world', [
      remarkBlockId({ generateId: ({ text }) => text.replaceAll(' ', '-') }),
    ]);

    expect(code).toContain('id: "hello-world"');
  });
});

describe('remark-image', () => {
  it('converts local images into imports with size info', async () => {
    const { code } = await compile(
      '![test image](./img.png)',
      [remarkImage()],
      path.join(fixtures, 'page.mdx'),
    );

    expect(code).toContain('import __img0 from "./img.png"');
    expect(code).toContain('alt: "test image"');
  });

  it('resolves sizes at runtime, where imports are unavailable', async () => {
    const options = await applySatteriPreset({ rehypeCodeOptions: false })('runtime');
    const { code } = await compileMdx({
      source: '![test image](./img.png)',
      filePath: path.join(fixtures, 'page.mdx'),
      environment: 'runtime',
      options,
    });

    expect(code).not.toContain('__img0');
    expect(code).toContain('width: "1"');
  });

  it('resolves sizes directly when useImport is disabled', async () => {
    const { code } = await compile(
      '![test image](./img.png)',
      [remarkImage({ useImport: false })],
      path.join(fixtures, 'page.mdx'),
    );

    // the fixture is a 1x1 png
    expect(code).toContain('width: "1"');
    expect(code).toContain('height: "1"');
  });

  it('measures a local image with a query and fragment', async () => {
    const { code } = await compile(
      '![image](/img.png?v=2#preview)',
      [remarkImage({ useImport: false, publicDir: fixtures })],
      path.join(fixtures, 'page.mdx'),
    );

    expect(code).toContain('src: "/img.png?v=2#preview"');
    expect(code).toContain('width: "1"');
  });

  it('keeps an unmeasurable SVG with a query', async () => {
    const { code } = await compile(
      '![image](/missing.svg?v=2)',
      [remarkImage({ useImport: false, publicDir: fixtures })],
      path.join(fixtures, 'page.mdx'),
    );

    expect(code).toContain('src: "/missing.svg?v=2"');
  });

  it('throws for missing images when sizes are resolved', async () => {
    await expect(
      compile(
        '![missing](./missing.png)',
        [remarkImage({ useImport: false })],
        path.join(fixtures, 'page.mdx'),
      ),
    ).rejects.toThrow();
  });

  it('hides missing images with onError: hide', async () => {
    const { code } = await compile(
      '![missing](./missing.png)',
      [remarkImage({ onError: 'hide', useImport: false })],
      path.join(fixtures, 'page.mdx'),
    );

    expect(code).not.toContain('missing.png');
  });

  it('decodes the URLs of local images only', async () => {
    const run = (url: string, options?: RemarkImageOptions) =>
      compile(`![image](${url})`, [remarkImage(options)], path.join(fixtures, 'page.mdx'));

    expect((await run('./100%25.png')).code).toContain('import __img0 from "./100%.png"');
    expect((await run('./100%.png')).code).toContain('import __img0 from "./100%.png"');
    expect((await run('data:image/png,%89PNG')).code).not.toContain('__img0');

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response(await fs.readFile(`${fixtures}/img.png`)));
    try {
      const cdn = await run('/logo.png?v=2#preview', { publicDir: 'https://example.com/images' });
      expect(cdn.code).toContain('src: "https://example.com/images/logo.png?v=2#preview"');
      const { code } = await run('https://example.com/100%25-green');
      expect(code).toContain('src: "https://example.com/100%25-green"');
    } finally {
      fetchMock.mockRestore();
    }

    expect((await run('https://', { onError: 'hide' })).code).not.toContain('https://');
  });
});

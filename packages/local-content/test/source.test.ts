import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loader, type MetaData, type PageData } from 'fumadocs-core/source';
import { createLocalSource, type ContentIntegration } from '@/index';

let dir: string;

beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'local-content-'));
  await fs.writeFile(path.join(dir, 'index.md'), 'hello');
  await fs.writeFile(path.join(dir, 'guide.md'), 'guide body');
  await fs.writeFile(path.join(dir, 'meta.json'), '{"title":"Docs"}');
  await fs.writeFile(path.join(dir, 'notes.txt'), 'plain text');
});

afterAll(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

type Page = { title: string; text?: string; load?: () => Promise<string> };
type Meta = { title?: string };

/** pages from `.md`, meta from `.json`, everything else skipped */
function integration(onParse?: (path: string) => void): ContentIntegration<Page, Meta> {
  return {
    include: ['*.md', '*.json'],
    async parse(file) {
      onParse?.(file.path);

      if (file.path.endsWith('.json')) {
        return { type: 'meta', data: JSON.parse(await file.read()) as Meta };
      }

      return {
        type: 'page',
        data: {
          title: path.basename(file.path, '.md'),
          load: () => file.read(),
        },
      };
    },
  };
}

describe('createLocalSource', () => {
  test('scans through the integration', async () => {
    const { files } = await createLocalSource({ dir, integration: integration() }).staticSource();

    expect(files.map((file) => `${file.type}:${file.path}`).sort()).toEqual([
      'meta:meta.json',
      'page:guide.md',
      'page:index.md',
    ]);
  });

  test('passes the integration data through untouched', async () => {
    const { files } = await createLocalSource({ dir, integration: integration() }).staticSource();

    const meta = files.find((file) => file.path === 'meta.json');
    if (meta?.type !== 'meta') throw new Error('expected meta.json');
    expect(meta.data).toEqual({ title: 'Docs' });

    const page = files.find((file) => file.path === 'guide.md');
    if (page?.type !== 'page') throw new Error('expected guide.md');
    expect(page.data.title).toBe('guide');
    expect(await page.data.load?.()).toBe('guide body');
  });

  test('applies baseDir to virtual paths', async () => {
    const source = createLocalSource({ dir, integration: integration() });
    const pages = loader({
      source: await source.staticSource({ baseDir: 'docs' }),
      baseUrl: '/',
    }).getPages();

    expect(pages.length).toBeGreaterThan(0);
    expect(pages.every((page) => page.path.startsWith('docs/'))).toBe(true);
  });

  test('reuses virtual file objects until a file is invalidated', async () => {
    const source = createLocalSource({ dir, integration: integration() });
    const first = await source.staticSource();
    const second = await source.staticSource();
    const firstGuide = first.files.find((file) => file.path === 'guide.md');
    const firstIndex = first.files.find((file) => file.path === 'index.md');

    expect(second.files.find((file) => file.path === 'guide.md')).toBe(firstGuide);

    source.invalidateFile(path.join(dir, 'guide.md'));
    const third = await source.staticSource();
    expect(third.files.find((file) => file.path === 'guide.md')).not.toBe(firstGuide);
    expect(third.files.find((file) => file.path === 'index.md')).toBe(firstIndex);
  });

  test('dynamicSource uses custom cache and invalidate reparses every file', async () => {
    const parsed: string[] = [];
    const source = createLocalSource({ dir, integration: integration((p) => parsed.push(p)) });
    const dynamic = source.dynamicSource();
    expect(dynamic.cache).toBe('custom');

    const first = await dynamic.files();
    expect(parsed).toHaveLength(3);

    parsed.length = 0;
    const second = await dynamic.files();
    expect(parsed).toHaveLength(0);
    expect(second.find((file) => file.path === 'guide.md')).toBe(
      first.find((file) => file.path === 'guide.md'),
    );

    dynamic.invalidate?.();
    parsed.length = 0;
    await dynamic.files();
    expect(parsed.sort()).toEqual(['guide.md', 'index.md', 'meta.json']);
  });

  test('invalidateAll reparses every file', async () => {
    const parsed: string[] = [];
    const source = createLocalSource({ dir, integration: integration((p) => parsed.push(p)) });

    await source.staticSource();
    parsed.length = 0;
    source.invalidateAll();
    await source.staticSource();

    expect(parsed.sort()).toEqual(['guide.md', 'index.md', 'meta.json']);
  });

  test('include overrides the integration patterns', async () => {
    const source = createLocalSource({ dir, include: ['*.json'], integration: integration() });

    const { files } = await source.staticSource();
    expect(files.map((file) => file.path)).toEqual(['meta.json']);
  });

  test('exposes dir and include for watcher adapters', () => {
    const source = createLocalSource({ dir, integration: integration() });

    expect(source.dir).toBe(path.resolve(dir));
    expect(source.include).toEqual(['*.md', '*.json']);
  });

  test('a file the integration skips is left out', async () => {
    const source = createLocalSource({
      dir,
      include: ['*'],
      integration: {
        include: ['*'],
        async parse(file) {
          if (!file.path.endsWith('.txt')) return undefined;
          return { type: 'page', data: { title: file.path, text: await file.read() } };
        },
      },
    });

    const { files } = await source.staticSource();
    expect(files.map((file) => file.path)).toEqual(['notes.txt']);
  });

  test('invalidates the files depending on a changed file', async () => {
    const parsed: string[] = [];
    const notified: string[] = [];
    const shared = path.join(dir, '../shared.md');
    let includes = true;
    const source = createLocalSource({
      dir,
      include: ['*.md'],
      integration: {
        include: ['*.md'],
        async parse(file) {
          parsed.push(file.path);
          if (includes && file.path === 'guide.md') file.addDependency(shared);
          return { type: 'page', data: { title: file.path } };
        },
      },
    });

    await source.staticSource();
    source.onDependency((file) => notified.push(file));
    expect(notified).toEqual([shared]);

    parsed.length = 0;
    expect(source.invalidateFile(shared)).toBe(true);
    await source.staticSource();
    expect(parsed).toEqual(['guide.md']);

    // the page changed and no longer depends on it
    includes = false;
    source.invalidateFile(path.join(dir, 'guide.md'));
    await source.staticSource();
    expect(source.invalidateFile(shared)).toBe(false);
  });

  test('invalidateFile reports whether the source uses a file', () => {
    const source = createLocalSource({ dir, integration: integration() });

    // content files, even before they are parsed
    expect(source.invalidateFile(path.join(dir, 'new.md'))).toBe(true);
    expect(source.invalidateFile(path.join(dir, 'notes.txt'))).toBe(false);
    expect(source.invalidateFile(path.join(dir, '../index.md'))).toBe(false);
  });

  test('a throwing parse is reported and skipped, not fatal', async () => {
    const source = createLocalSource({
      dir,
      include: ['*.md'],
      integration: {
        include: ['*.md'],
        async parse(file) {
          if (file.path === 'guide.md') throw new Error('boom');
          return { type: 'page', data: { title: file.path } };
        },
      },
    });

    const { files } = await source.staticSource();
    expect(files.map((file) => file.path)).toEqual(['index.md']);
  });
});

test('a meta file in code runs at the params of the pages of its folder', async () => {
  const content = await fs.mkdtemp(path.join(os.tmpdir(), 'local-content-params-'));
  await fs.mkdir(path.join(content, '[framework]'));
  // it lists nothing, its page does
  await fs.writeFile(path.join(content, '[framework]/meta.json'), '{}');
  await fs.writeFile(path.join(content, '[framework]/deploy.md'), 'deploy');
  const source = createLocalSource<PageData, MetaData>({
    dir: content,
    integration: {
      include: ['**/*.md', '**/*.json'],
      async parse(file) {
        if (file.path.endsWith('.json'))
          return {
            type: 'meta',
            data: {},
            dataAt: async (params) => ({ title: params.framework.toUpperCase() }),
          };
        return { type: 'page', data: { title: 'Deploy', staticParams: [{ framework: 'waku' }] } };
      },
    },
  });

  const tree = loader({ source: await source.staticSource(), baseUrl: '/' }).getPageTree();
  expect(tree.children.map((node) => node.name)).toEqual(['WAKU']);
  await fs.rm(content, { recursive: true, force: true });
});

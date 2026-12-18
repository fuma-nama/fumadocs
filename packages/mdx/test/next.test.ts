import { describe, expect, test } from 'vitest';
import { existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { createMDX } from '@/next';

describe('Next.js config', () => {
  test('emits queried JSON meta files as JavaScript in Turbopack', () => {
    const config = createMDX({ macro: { include: ['**/source.ts'] } })();
    const rule = config.turbopack?.rules?.['*.json'] as {
      as?: string;
      loaders: { options?: Record<string, unknown> }[];
    };

    expect(rule.as).toBe('*.js');
    // the meta loader derives its JSON output format from `type`
    expect(rule.loaders[0]?.options).toMatchObject({ type: 'turbopack' });
  });

  test('matches include patterns from the project root in Turbopack', () => {
    const include = ['lib/**/*.ts', './src/*.ts', '../../packages/**/*.ts', '**/*.ts', '*.ts'];
    const config = createMDX({ macro: { include } })();

    expect(Object.keys(config.turbopack?.rules ?? {})).toEqual(
      expect.arrayContaining(['./lib/**/*.ts', ...include.slice(1)]),
    );
  });

  test('never runs the macro on node_modules in Turbopack, like in webpack', () => {
    const config = createMDX({ macro: { include: ['**/source.ts'] } })();
    const rules = config.turbopack?.rules?.['**/source.ts'] as { condition?: unknown }[];

    // `foreign` is Turbopack's condition for code in node_modules
    for (const rule of rules)
      expect(rule.condition).toMatchObject({ all: expect.arrayContaining([{ not: 'foreign' }]) });
  });

  test('compiles the macro for the browser in client code of Turbopack', () => {
    const config = createMDX({ macro: { include: ['**/source.ts'] } })();
    const rules = config.turbopack?.rules?.['**/source.ts'] as {
      condition: { all: unknown[] };
      loaders: { options: Record<string, unknown> }[];
    }[];
    const targets = rules.map((rule) => [
      rule.condition.all.at(-1),
      rule.loaders[0]?.options.browser,
    ]);

    expect(targets).toEqual([
      ['browser', true],
      [{ not: 'browser' }, false],
    ]);
    // the loaders of content files compile the same for both
    const mdx = config.turbopack?.rules?.['*.{md,mdx}'] as {
      loaders: { options: Record<string, unknown> }[];
    };
    expect(mdx.loaders[0]?.options).not.toHaveProperty('browser');
  });

  test('the loader processes of Turbopack share a directory without the outputs of earlier builds', async () => {
    const distDir = await fs.mkdtemp(path.join(os.tmpdir(), 'next-config-'));
    const sharedDir = path.join(distDir, 'fumadocs-mdx');
    await fs.mkdir(sharedDir);
    await fs.writeFile(path.join(sharedDir, 'page'), '');

    const config = createMDX()({ distDir });
    const mdx = config.turbopack?.rules?.['*.{md,mdx}'] as {
      loaders: { options: Record<string, unknown> }[];
    };
    expect(mdx.loaders[0]?.options.sharedDir).toBe(sharedDir);
    expect(existsSync(sharedDir)).toBe(false);
  });
});

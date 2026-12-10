import { describe, expect, test } from 'vitest';
import { createMDX } from '@/next';
import zod from 'zod/package.json' with { type: 'json' };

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

  test('passes the installed versions of the dependencies of the app to the loaders of Turbopack', () => {
    const config = createMDX()();
    const rule = config.turbopack?.rules?.['*.{md,mdx}'] as unknown as {
      loaders: { options: { versions: string[] } }[];
    };
    // of this package, the tests run in it
    const { versions } = rule.loaders[0].options;

    expect(versions).toContain(zod.version);
    for (const version of versions) expect(version).toMatch(/^\d+\.\d+\.\d+/);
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
});

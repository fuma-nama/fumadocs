import { describe, expect, test } from 'vitest';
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

  test('never runs the macro on node_modules in Turbopack, like in webpack', () => {
    const config = createMDX({ macro: { include: ['**/source.ts'] } })();
    const rule = config.turbopack?.rules?.['**/source.ts'] as { condition?: unknown };

    // `foreign` is Turbopack's condition for code in node_modules
    expect(rule.condition).toMatchObject({ all: expect.arrayContaining([{ not: 'foreign' }]) });
  });

  test('passes the installed versions of the dependencies of the app to the Turbopack loaders', () => {
    const config = createMDX()();
    const rule = config.turbopack?.rules?.['*.json'] as {
      loaders: { options?: { versions?: string[] } }[];
    };
    // of this package, the tests run in it
    const versions = rule.loaders[0]?.options?.versions ?? [];

    expect(versions.length).toBeGreaterThan(0);
    for (const version of versions) expect(version).toMatch(/^\d+\.\d+\.\d+/);
  });
});

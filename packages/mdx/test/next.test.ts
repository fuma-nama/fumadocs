import { rmSync } from 'node:fs';
import { afterAll, describe, expect, test } from 'vitest';
import { createMDX } from '@/next';
import { runsAddress } from '@/next/runs';

// a test worker ends without the exit of a process
afterAll(() => rmSync(runsAddress(process.pid), { force: true }));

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

  test('keeps the position of its Turbopack rules when the config has rules', () => {
    const withMDX = createMDX();
    const own = Object.keys(withMDX().turbopack?.rules ?? {});
    const config = withMDX({
      turbopack: { rules: { '*.svg': { loaders: ['svg'] }, '*.yaml': { loaders: ['yaml'] } } },
    });

    expect(Object.keys(config.turbopack?.rules ?? {})).toEqual([...own, '*.svg']);
    expect(config.turbopack?.rules?.['*.yaml']).toMatchObject({ as: '*.js' });
  });
});

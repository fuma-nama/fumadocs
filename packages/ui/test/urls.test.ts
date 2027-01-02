import { afterEach, expect, test, vi } from 'vitest';
import { getHash, isActive } from '../src/utils/urls';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('getHash decodes the URL hash', () => {
  const cases: [string, string][] = [
    ['', ''],
    ['#tab-rust', 'tab-rust'],
    ['#%E6%A0%87%E7%AD%BE-cpp', '标签-cpp'],
    ['#caf%C3%A9', 'café'],
    // malformed escape, kept as-is
    ['#100%', '100%'],
  ];

  for (const [hash, expected] of cases) {
    vi.stubGlobal('window', { location: { hash } });
    expect(getHash()).toBe(expected);
  }
});

test('isActive matches encoded and decoded pathnames', () => {
  const encoded = '/docs/%E4%BD%A0%E5%A5%BD';

  expect(isActive(encoded, encoded)).toBe(true);
  expect(isActive(encoded, '/docs/你好/')).toBe(true);
  expect(isActive('/docs/你好', encoded)).toBe(true);
  expect(isActive(encoded, '/docs/你好/page', true)).toBe(true);
  expect(isActive(encoded, '/docs/你')).toBe(false);
  // malformed escape, kept as-is
  expect(isActive('/docs/100%', '/docs/100%')).toBe(true);
});

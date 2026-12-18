import { describe, expect, test } from 'vitest';
import { negotiateLanguage } from '@/utils/accept-language';

describe('negotiate language', () => {
  test('missing header accepts everything', () => {
    expect(negotiateLanguage(null, ['en', 'fr', 'cn'])).toBe('en');
  });

  test('empty header accepts nothing', () => {
    expect(negotiateLanguage('', ['en', 'fr'])).toBeUndefined();
  });

  test('picks an accepted language', () => {
    expect(negotiateLanguage('fr', ['en', 'fr', 'cn'])).toBe('fr');
    expect(negotiateLanguage('de', ['en', 'fr'])).toBeUndefined();
  });

  test('orders by quality, then header order', () => {
    expect(negotiateLanguage('fr;q=0.8, en', ['fr', 'en'])).toBe('en');
    expect(negotiateLanguage('en; q=0.5, fr', ['en', 'fr'])).toBe('fr');
    expect(negotiateLanguage('fr-CA, en', ['en', 'fr'])).toBe('fr');
    expect(negotiateLanguage('en-US, fr-FR, en-GB', ['fr', 'en'])).toBe('en');
    expect(negotiateLanguage('en-US, zh-Hant-TW', ['zh-Hant', 'en'])).toBe('en');
  });

  test('matches prefixes in both directions', () => {
    expect(negotiateLanguage('en', ['en-US', 'fr'])).toBe('en-US');
    expect(negotiateLanguage('en-US', ['en', 'fr'])).toBe('en');
    expect(negotiateLanguage('zh-Hant', ['en', 'zh-Hans-CN', 'zh-Hant-TW'])).toBe('zh-Hant-TW');
    expect(negotiateLanguage('zh-Hant-TW', ['zh', 'zh-Hant', 'zh-Hans'])).toBe('zh-Hant');
    expect(negotiateLanguage('en', ['eng'])).toBeUndefined();
  });

  test('closest range decides the quality', () => {
    expect(negotiateLanguage('en', ['en-US', 'en'])).toBe('en');
    expect(negotiateLanguage('en-US, en;q=0.9', ['en', 'en-US'])).toBe('en-US');
    expect(negotiateLanguage('zh, zh-Hant;q=0.5, ja;q=0.8', ['zh-Hant-TW', 'ja'])).toBe('ja');
    expect(negotiateLanguage('en-US;q=0.5, en-Latn, fr;q=0.8', ['fr', 'en'])).toBe('en');
  });

  test('rejects languages with zero quality', () => {
    expect(negotiateLanguage('en;q=0, *', ['en', 'fr'])).toBe('fr');
    expect(negotiateLanguage('*;q=0, fr', ['en', 'fr'])).toBe('fr');
    expect(negotiateLanguage('en, en-US;q=0', ['en-US'])).toBeUndefined();
    expect(negotiateLanguage('en;q=0, en-US', ['en-US'])).toBe('en-US');
    expect(negotiateLanguage('zh, zh-Hant;q=0', ['zh-Hant-TW', 'zh-Hans-CN'])).toBe('zh-Hans-CN');
  });

  test('ignores malformed ranges', () => {
    expect(negotiateLanguage('en;q=abc, fr;q=0.5', ['en', 'fr'])).toBe('fr');
    expect(negotiateLanguage('en;q=2, fr;q=0.5', ['en', 'fr'])).toBe('fr');
    expect(negotiateLanguage(' , ;q=1, fr', ['en', 'fr'])).toBe('fr');
  });

  test('case-insensitive', () => {
    expect(negotiateLanguage('EN-us; Q=0.5', ['en-US'])).toBe('en-US');
  });
});

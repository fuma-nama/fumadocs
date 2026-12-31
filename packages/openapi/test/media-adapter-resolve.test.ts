import { describe, expect, test } from 'vitest';
import { defaultAdapters } from '@/requests/media/adapter';
import { resolveMediaAdapter } from '@/requests/media/resolve-adapter';

describe('Media Adapter Resolution', () => {
  test('resolves exact match', () => {
    const adapter = resolveMediaAdapter('application/json', defaultAdapters);
    expect(adapter).toBe(defaultAdapters['application/json']);
  });

  test('resolves case-insensitive match', () => {
    const adapter = resolveMediaAdapter('Application/JSON', defaultAdapters);
    expect(adapter).toBe(defaultAdapters['application/json']);
  });

  test('resolves with charset parameter', () => {
    const adapter = resolveMediaAdapter('application/json; charset=utf-8', defaultAdapters);
    expect(adapter).toBe(defaultAdapters['application/json']);
  });

  test('resolves +json suffix variants', () => {
    // These should all resolve to application/json adapter
    const variants = [
      'application/json-patch+json',
      'application/merge-patch+json',
      'application/ld+json',
      'application/vnd.api+json',
      'application/hal+json',
      'application/problem+json',
      'application/vnd.oai.openapi+json',
    ];

    for (const variant of variants) {
      const adapter = resolveMediaAdapter(variant, defaultAdapters);
      expect(adapter, variant).toBe(defaultAdapters['application/json']);
    }
  });

  test('resolves +xml suffix variants', () => {
    const variants = ['application/soap+xml', 'application/rss+xml'];

    for (const variant of variants) {
      const adapter = resolveMediaAdapter(variant, defaultAdapters);
      expect(adapter).toBe(defaultAdapters['application/xml']);
    }
  });

  test('preserves XML strings and serializes XML objects', () => {
    const adapter = resolveMediaAdapter('application/xml', defaultAdapters);
    expect(adapter?.encode({ body: { item: { id: 7 } } })).toBe('<item>\n  <id>7</id>\n</item>');
    expect(adapter?.encode({ body: '<id>7</id>' })).toBe('<id>7</id>');
  });

  test('resolves text/plain with parameters', () => {
    const adapter = resolveMediaAdapter('text/plain; charset=utf-8', defaultAdapters);
    expect(adapter).toBe(defaultAdapters['text/plain']);
    // the text itself, not a JSON string
    expect(adapter?.encode({ body: 'say "hi"' })).toBe('say "hi"');
  });

  test('returns undefined for unsupported media type', () => {
    const adapter = resolveMediaAdapter('application/yaml', defaultAdapters);
    expect(adapter).toBeUndefined();
  });

  test('returns undefined for unsupported +suffix', () => {
    const adapter = resolveMediaAdapter('application/custom+yaml', defaultAdapters);
    expect(adapter).toBeUndefined();
  });
});

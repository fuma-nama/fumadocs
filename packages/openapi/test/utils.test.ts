import { describe, expect, test } from 'vitest';
import { pathnameFromRequest } from '@/requests/generators';
import { defaultAdapters } from '@/requests/media/adapter';
import { encodeRequestData } from '@/requests/media/encode';
import { cookieString } from '@/requests/string-utils';
import type { RequestData } from '@/requests/types';

describe('URL utilities', () => {
  describe('resolveRequestData', () => {
    test.each([
      ['/api/users/{id}', '123', '/api/users/123'],
      ['/api/users/{id}/permissions/{id}', '123', '/api/users/123/permissions/123'],
      ['/api/users/{id}/permissions/{id}', 'a$$b', '/api/users/a$$b/permissions/a$$b'],
    ])('substitutes path parameters in %s with %s', (pathname, value, expected) => {
      const requestData: RequestData = {
        method: 'get',
        path: {
          id: { value },
        },
        query: {},
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest(pathname, requestData)).toBe(expected);
    });

    test('multiple path parameters', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {
          userId: { value: '123' },
          postId: { value: '456' },
        },
        query: {},
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest('/api/users/{userId}/posts/{postId}', requestData)).toBe(
        '/api/users/123/posts/456',
      );
    });

    test('array path parameter', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {
          segments: { value: 'api/v1/users' },
        },
        query: {},
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest('/{segments}', requestData)).toBe('/api/v1/users');
    });

    test('adds query parameters to clean path', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {},
        query: {
          limit: { values: ['10'] },
          offset: { values: ['20'] },
        },
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest('/api/users', requestData)).toBe('/api/users?limit=10&offset=20');
    });

    test('handles array query parameters', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {},
        query: {
          tags: { values: ['javascript', 'typescript'] },
        },
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest('/api/posts', requestData)).toBe(
        '/api/posts?tags=javascript&tags=typescript',
      );
    });

    // Core test cases for paths with existing query parameters (legacy API support)
    test('path with existing query parameter - verbose example', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {},
        query: {
          limit: { values: ['5'] },
        },
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest('/api/foo/bar?verbose=true', requestData)).toBe(
        '/api/foo/bar?verbose=true&limit=5',
      );
    });

    test('path with existing query parameters and path parameters', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {
          userId: { value: '123' },
        },
        query: {
          include: { values: ['profile'] },
        },
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest('/api/users/{userId}/posts?published=true', requestData)).toBe(
        '/api/users/123/posts?published=true&include=profile',
      );
    });

    test('overrides existing query parameter with new value', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {},
        query: {
          verbose: { values: ['false'] },
        },
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest('/api/foo/bar?verbose=true', requestData)).toBe(
        '/api/foo/bar?verbose=false',
      );
    });

    test('replaces existing array parameter', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {},
        query: {
          tags: { values: ['new', 'updated'] },
        },
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest('/api/posts?tags=old&tags=legacy', requestData)).toBe(
        '/api/posts?tags=new&tags=updated',
      );
    });

    test('handles empty query parameters object', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {},
        query: {},
        header: {},
        cookie: {},
      };

      expect(pathnameFromRequest('/api/foo/bar?verbose=true', requestData)).toBe(
        '/api/foo/bar?verbose=true',
      );
    });

    test('complex scenario with path params, existing query, and new query params', () => {
      const requestData: RequestData = {
        method: 'get',
        path: {
          orgId: { value: 'acme' },
          projectId: { value: 'web-app' },
        },
        query: {
          include: { values: ['members', 'settings'] },
          format: { values: ['json'] },
          debug: { values: ['true'] },
        },
        header: {},
        cookie: {},
      };

      const result = pathnameFromRequest(
        '/api/orgs/{orgId}/projects/{projectId}?version=latest&archived=false',
        requestData,
      );
      expect(result).toBe(
        '/api/orgs/acme/projects/web-app?version=latest&archived=false&include=members&include=settings&format=json&debug=true',
      );
    });
  });
});

test('serializes matrix path parameters', () => {
  const encode = (value: unknown, explode: boolean) =>
    encodeRequestData(
      { method: 'get', path: { id: value }, query: {}, header: {}, cookie: {} },
      defaultAdapters,
      [{ name: 'id', in: 'path', style: 'matrix', explode }],
    ).path.id.value;

  expect(encode([3, 4], true)).toBe(';id=3;id=4');
  expect(encode([3, 4], false)).toBe(';id=3,4');
  expect(encode({ a: 1, b: 2 }, true)).toBe(';a=1;b=2');
  expect(encode({ a: 1, b: 2 }, false)).toBe(';id=a,1,b,2');
});

test('percent-encodes path parameter values but not their delimiters', () => {
  const encode = (value: unknown, style?: 'simple' | 'label' | 'matrix', explode = false) =>
    encodeRequestData(
      { method: 'get', path: { id: value }, query: {}, header: {}, cookie: {} },
      defaultAdapters,
      [{ name: 'id', in: 'path', style, explode }],
    ).path.id.value;

  expect(encode('report#1')).toBe('report%231');
  expect(encode('a/b?c d%')).toBe('a%2Fb%3Fc%20d%25');
  expect(encode(['a b', 'c/d'])).toBe('a%20b,c%2Fd');
  expect(encode({ 'k y': 'a,b' }, 'simple', true)).toBe('k%20y=a%2Cb');
  expect(encode(['a b', 'c'], 'label', true)).toBe('.a%20b.c');
  expect(encode('a;b', 'matrix')).toBe(';id=a%3Bb');
  expect(encode({ x: 'a=b' }, 'matrix', true)).toBe(';x=a%3Db');
  expect(encode(JSON.parse('{"__proto__":"x","ok":"y"}'))).toBe('__proto__,x,ok,y');

  const json = encodeRequestData(
    { method: 'get', path: { id: { a: '/' } }, query: {}, header: {}, cookie: {} },
    defaultAdapters,
    [{ name: 'id', in: 'path', content: { 'application/json': {} } }],
  ).path.id.value;
  expect(decodeURIComponent(json)).toBe(JSON.stringify({ a: '/' }));
  expect(json).not.toMatch(/[/{}"]/);
});

test('sends a path parameter with reserved characters to the right URL', () => {
  const data = encodeRequestData(
    {
      method: 'get',
      path: { name: 'report#1' },
      query: { q: 'a&b' },
      header: { 'X-Name': 'a/b c' },
      cookie: {},
    },
    defaultAdapters,
  );

  expect(pathnameFromRequest('/files/{name}', data)).toBe('/files/report%231?q=a%26b');
  // headers are not part of the URL
  expect(data.header['X-Name'].value).toBe('a/b c');
});

test('serializes cookie parameters by their style', () => {
  const cookie = (value: unknown, style?: 'form' | 'cookie', explode?: boolean) =>
    cookieString(
      encodeRequestData(
        { method: 'get', path: {}, query: {}, header: {}, cookie: { color: value } },
        defaultAdapters,
        [{ name: 'color', in: 'cookie', style, explode }],
      ).cookie,
    );
  const list = ['blue', 'black', 'brown'];
  const rgb = { R: 100, G: 200, B: 150 };

  // https://spec.openapis.org/oas/v3.2.0.html#style-examples
  for (const style of ['form', 'cookie'] as const) {
    expect(cookie('blue', style)).toBe('color=blue');
    expect(cookie(list, style, false)).toBe('color=blue,black,brown');
    expect(cookie(rgb, style, false)).toBe('color=R,100,G,200,B,150');
  }
  expect(cookie(list)).toBe('color=blue&color=black&color=brown');
  expect(cookie(rgb)).toBe('R=100&G=200&B=150');
  expect(cookie(list, 'cookie')).toBe('color=blue; color=black; color=brown');
  expect(cookie(rgb, 'cookie')).toBe('R=100; G=200; B=150');

  expect(cookie(['a b', 'c;d'])).toBe('color=a%20b&color=c%3Bd');
  expect(cookie('Hello%2C world!', 'cookie')).toBe('color=Hello%2C world!');
});

test('serializes delimited query parameters without exploding them by default', () => {
  const query = (style: 'form' | 'spaceDelimited' | 'pipeDelimited', explode?: boolean) =>
    encodeRequestData(
      { method: 'get', path: {}, query: { id: [3, 4, 5] }, header: {}, cookie: {} },
      defaultAdapters,
      [{ name: 'id', in: 'query', style, explode }],
    ).query.id.values;

  // https://spec.openapis.org/oas/v3.2.0.html#style-examples
  expect(query('spaceDelimited')).toEqual(['3 4 5']);
  expect(query('pipeDelimited')).toEqual(['3|4|5']);
  expect(query('pipeDelimited', true)).toEqual([3, 4, 5]);
  expect(query('form')).toEqual([3, 4, 5]);

  const object = (style: 'form' | 'spaceDelimited' | 'pipeDelimited') =>
    encodeRequestData(
      { method: 'get', path: {}, query: { color: { R: 100, G: 200 } }, header: {}, cookie: {} },
      defaultAdapters,
      [{ name: 'color', in: 'query', style, explode: false }],
    ).query.color.values;

  expect(object('spaceDelimited')).toEqual(['R 100 G 200']);
  expect(object('pipeDelimited')).toEqual(['R|100|G|200']);
  expect(object('form')).toEqual(['R,100,G,200']);
});

test('serializes nested parameter values as JSON', () => {
  const url = (
    value: unknown,
    param: { in?: 'query' | 'path'; style?: 'deepObject'; explode?: boolean } = {},
  ) => {
    const { in: type = 'query', ...rest } = param;
    const data = encodeRequestData(
      { method: 'get', path: {}, query: {}, header: {}, cookie: {}, [type]: { filter: value } },
      defaultAdapters,
      [{ name: 'filter', in: type, ...rest }],
    );
    return decodeURIComponent(pathnameFromRequest(type === 'path' ? '/{filter}' : '/', data));
  };
  const items = [{ field: 'a' }, { field: 'b' }];
  const nested = { created: { gte: 1 }, tags: ['a', 'b'] };

  expect(url(items)).toBe('/?filter={"field":"a"}&filter={"field":"b"}');
  expect(url(items, { explode: false })).toBe('/?filter={"field":"a"},{"field":"b"}');
  expect(url(items, { in: 'path' })).toBe('/{"field":"a"},{"field":"b"}');
  expect(url(nested)).toBe('/?created={"gte":1}&tags=a,b');
  expect(url(nested, { style: 'deepObject' })).toBe(
    '/?filter[created]={"gte":1}&filter[tags]=a&filter[tags]=b',
  );
});

test('leaves out unset members of parameter values', () => {
  const query = (value: unknown, style?: 'deepObject') =>
    encodeRequestData(
      { method: 'get', path: {}, query: { filter: value }, header: {}, cookie: {} },
      defaultAdapters,
      [{ name: 'filter', in: 'query', style }],
    ).query;

  expect(query({ a: 0, b: undefined, c: null, d: '' })).toEqual({
    a: { values: ['0'] },
    d: { values: [''] },
  });
  expect(query({ a: false, b: undefined }, 'deepObject')).toEqual({
    'filter[a]': { values: ['false'] },
  });
  expect(query([1, null, 2])).toEqual({ filter: { values: [1, 2] } });
  expect(query({ tags: ['a', null] }, 'deepObject')).toEqual({
    'filter[tags]': { values: ['a'] },
  });
});

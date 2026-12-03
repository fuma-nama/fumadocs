import { createMagicProxy } from '@scalar/json-magic/magic-proxy';
import { expect, test, vi } from 'vitest';
import type { Document } from '@/types';
import { fromSchema } from '@/utils/pages/builder';
import { createAutoPreset } from '@/utils/pages/preset-auto';
import { toStaticData } from '@/utils/pages/to-static-data';

vi.mock('@scalar/json-magic/magic-proxy', () => ({
  createMagicProxy: vi.fn((document: Record<string, unknown>) => document),
}));

test('reuses the magic proxy for the same document', () => {
  const document: Document = {
    openapi: '3.2.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/users': {
        get: {
          responses: {},
          summary: 'List users',
        },
      },
    },
  };
  const page = {
    document: 'test',
    operations: [{ path: '/users', method: 'get' as const }],
  };
  const otherDocument = { ...document };

  fromSchema('test', document, createAutoPreset({}));
  toStaticData(page, document);
  toStaticData(page, document);
  toStaticData(page, otherDocument);

  expect(createMagicProxy).toHaveBeenCalledTimes(2);
  expect(createMagicProxy).toHaveBeenCalledWith(document);
  expect(createMagicProxy).toHaveBeenCalledWith(otherDocument);
});

test('indexes visible operation headings without operation IDs', () => {
  const document: Document = {
    openapi: '3.2.0',
    info: { title: 'Test', version: '1.0.0' },
    paths: {
      '/users': {
        get: { summary: 'List users', description: 'Returns all users.', responses: {} },
      },
      '/teams': {
        summary: 'Teams endpoint',
        get: { description: 'Returns all teams.', responses: {} },
      },
    },
    webhooks: {
      userCreated: { post: { responses: {} } },
    },
  };
  const page = {
    document: 'test',
    showTitle: true,
    operations: [
      { path: '/users', method: 'get' as const },
      { path: '/teams', method: 'get' as const },
    ],
    webhooks: [{ name: 'userCreated', method: 'post' as const }],
  };

  const { toc, structuredData } = toStaticData(page, document);

  expect(toc).toEqual([
    { depth: 2, title: 'List users', url: '#list-users' },
    { depth: 2, title: 'Teams endpoint', url: '#teams-endpoint' },
    { depth: 2, title: '/userCreated', url: '#usercreated' },
  ]);
  expect(structuredData.contents).toEqual([
    { content: 'Returns all users.', heading: 'list-users' },
    { content: 'Returns all teams.', heading: 'teams-endpoint' },
  ]);
  expect(toStaticData({ ...page, showTitle: false }, document).toc).toEqual([]);
});

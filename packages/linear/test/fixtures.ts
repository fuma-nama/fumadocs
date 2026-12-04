import type { LinearClient } from '@linear/sdk';
import { vi } from 'vitest';

export interface TestDocument {
  id: string;
  slugId: string;
  title: string;
  icon?: string | null;
  content?: string | null;
  url: string;
  createdAt: string;
  updatedAt: string;
  sortOrder: number;
  subDocumentSortOrder?: number | null;
  parentDocument?: { id: string } | null;
}

export function doc(id: string, title: string, options: Partial<TestDocument> = {}): TestDocument {
  const slugId = id.padEnd(12, '0');
  return {
    id,
    slugId,
    title,
    icon: null,
    content: `# ${title}`,
    url: `https://linear.app/acme/document/${title.toLowerCase()}-${slugId}`,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    sortOrder: 0,
    subDocumentSortOrder: null,
    parentDocument: null,
    ...options,
  };
}

/** a Linear client answering the queries of the integration, `signed` gives the content with signed file URLs */
export function createClient(
  documents: TestDocument[],
  { pageSize = 100, signed = (content: string) => content } = {},
) {
  const rawRequest = vi.fn(
    async (
      query: string,
      variables: { after?: string; id?: string },
      headers?: Record<string, string>,
    ) => {
      if (query.includes('FumadocsDocument(')) {
        const found = documents.find((item) => item.id === variables.id);
        const content = found?.content ?? null;
        return {
          data: {
            document: {
              content:
                content && headers?.['public-file-urls-expire-in'] ? signed(content) : content,
            },
          },
        };
      }

      const start = variables.after ? Number(variables.after) : 0;
      const end = start + pageSize;
      return {
        data: {
          documents: {
            nodes: documents.slice(start, end),
            pageInfo: {
              hasNextPage: end < documents.length,
              endCursor: end < documents.length ? String(end) : null,
            },
          },
        },
      };
    },
  );

  return { client: { client: { rawRequest } } as unknown as LinearClient, rawRequest };
}

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import type { SearchServer } from '@/search/server';
import type { LLMsWithPages } from '@/source/llms';
import type { LoaderConfig, LoaderOutput } from '@/source/loader';
import type { Awaitable } from '@/types';

/**
 * Register a `search` tool, backed by a search server from `fumadocs-core/search/server`.
 */
export function registerSearchTool(mcp: McpServer, server: SearchServer): void {
  mcp.registerTool(
    'search',
    {
      title: 'Search Docs',
      description: 'Search docs pages with a query',
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      inputSchema: z
        .object({
          query: z.string(),
          locale: z.string().optional(),
        })
        .strict(),
    },
    async ({ query, locale }) => ({
      content: [{ type: 'text', text: JSON.stringify(await server.search(query, { locale })) }],
    }),
  );
}

/**
 * Register `list_pages` and `get_page` tools, backed by a source and its `llms()` renderer.
 */
export function registerSourceTools<C extends LoaderConfig>(
  mcp: McpServer,
  source: LoaderOutput<C> | (() => Awaitable<LoaderOutput<C>>),
  llms: LLMsWithPages<C['page']>,
): void {
  mcp.registerTool(
    'list_pages',
    {
      title: 'List Pages',
      description: 'List all docs pages with their pathnames (URLs)',
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      inputSchema: z.object({}).strict(),
    },
    async () => ({
      content: [{ type: 'text', text: await llms.index() }],
    }),
  );

  mcp.registerTool(
    'get_page',
    {
      title: 'Get Page',
      description: 'Get the Markdown content of a docs page by its pathname (URL)',
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      inputSchema: z
        .object({
          url: z.string(),
        })
        .strict(),
    },
    async ({ url }) => {
      const loader = typeof source === 'function' ? await source() : source;
      // search results have the hash of a heading
      const pathname = url.replace(/[?#].*$/, '');
      const page = loader.getPageByUrl(pathname);
      // `llms.txt` links the `.md` files of pages
      const text = page
        ? await llms.page(page)
        : pathname.endsWith('.md')
          ? await (await llms.serve(pathname))?.text()
          : undefined;

      if (text === undefined)
        return {
          content: [{ type: 'text', text: `page not found: ${url}` }],
          isError: true,
        };

      return {
        content: [{ type: 'text', text }],
      };
    },
  );
}

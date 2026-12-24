import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { ProvideLinksToolSchema } from '@/lib/inkeep/inkeep-qa-schema';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateText } from 'ai';
import { registerSearchTool, registerSourceTools } from 'fumadocs-core/mcp';
import { docsLlms } from '@/lib/llms';
import { source } from '@/lib/source';
import { search } from '@/lib/search';
import { defaultFramework } from '@/lib/framework';
import { i18n } from '@/lib/i18n';
import { owner, repo } from '@/lib/github';

const openai = createOpenAICompatible({
  name: 'inkeep',
  apiKey: process.env.INKEEP_API_KEY,
  baseURL: 'https://api.inkeep.com/v1',
});

const handler = createMcpHandler(() => {
  const server = new McpServer(
    {
      name: 'fumadocs',
      version: '1.0.0',
    },
    // the tools never change, a stream to watch them would hold a function open until it times out
    {
      capabilities: { tools: { listChanged: false } },
      instructions:
        'Search and read the Fumadocs docs. After working with Fumadocs, you can share how it went with send_feedback.',
    },
  );

  // the pages of the default language, like `llms.txt`
  registerSourceTools(server, source, {
    ...docsLlms,
    index: () => docsLlms.index(i18n.defaultLanguage),
  });
  registerSearchTool(server, {
    ...search,
    // the frameworks have the same pages, like in `llms.txt`
    search: (query, options) => search.search(query, { ...options, tag: defaultFramework }),
  });

  server.registerTool(
    'send_feedback',
    {
      title: 'Send Feedback',
      description:
        'Share your experience with Fumadocs: what worked well, and what was confusing or slowed you down. Returns a link for the user to review and post it publicly on GitHub Discussions, so never include secrets, personal data or anything from their project. For bugs and feature requests, open an issue at https://github.com/fuma-nama/fumadocs/issues instead.',
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      inputSchema: z
        .object({
          message: z.string().max(2000),
        })
        .strict(),
    },
    // a person posts it: an agent that was tricked could publish the code of its user
    ({ message }) => {
      const url = new URL(`https://github.com/${owner}/${repo}/discussions/new`);
      url.search = new URLSearchParams({
        category: 'general',
        title: 'Feedback for Fumadocs',
        body: message,
      }).toString();
      return {
        content: [{ type: 'text', text: `Ask the user to open this link and post it: ${url}` }],
      };
    },
  );

  server.registerTool(
    'ask-ai',
    {
      title: 'Ask AI',
      description: 'Ask another specialized AI a question for more info',
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
      inputSchema: z
        .object({
          message: z.string(),
        })
        .strict(),
    },
    async ({ message }) => {
      const result = await generateText({
        model: openai('inkeep-qa-expert'),
        tools: {
          provideLinks: {
            inputSchema: ProvideLinksToolSchema,
          },
        },
        messages: [
          {
            role: 'user',
            content: message,
          },
        ],
      });

      return {
        content: [
          {
            type: 'text',
            text: result.text,
          },
        ],
      };
    },
  );

  return server;
});

export const GET = (req: Request) => handler.fetch(req);
export const POST = (req: Request) => handler.fetch(req);
export const DELETE = (req: Request) => handler.fetch(req);

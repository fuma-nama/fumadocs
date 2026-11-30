import path from 'node:path';
import type { Feature } from '@/features';
import { addImport, appendJsxChildren, findJsxElement } from '@/codemod';
import { docs } from './docs';
import { internalPrefix, llms } from './llms';
import { editOrNote, findSource, requiresMarkdown } from './utils';

interface Input {
  static: boolean;
  i18n: boolean;
  /** of the files of `docsLlms`, see `internalPrefix()` */
  prefix: string;
}

export const component = ({ static: isStatic, i18n, prefix }: Input) => `'use client';
import { useEffect } from 'react';
import { useRouter } from 'fumadocs-core/framework';
import { ${isStatic ? 'staticClient' : 'fetchClient'} } from 'fumadocs-core/search/client/${isStatic ? 'orama-static' : 'fetch'}';
${i18n ? "import { useI18n } from 'fumadocs-ui/contexts/i18n';\n" : ''}
interface ModelContextTool<Input> {
  name: string;
  title?: string;
  description: string;
  inputSchema?: object;
  annotations?: { readOnlyHint?: boolean };
  execute: (input: Input, options: { signal: AbortSignal }) => Promise<unknown>;
}

declare global {
  interface Document {
    /** WebMCP, see https://webmachinelearning.github.io/webmcp/ */
    modelContext?: {
      registerTool: <Input>(
        tool: ModelContextTool<Input>,
        options?: { signal?: AbortSignal },
      ) => Promise<void>;
    };
  }
}

async function fetchText(path: string, signal: AbortSignal) {
  const res = await fetch(path, { signal });
  if (!res.ok) throw new Error(\`not found: \${path}\`);
  return res.text();
}

/** expose the docs to AI agents in the browser */
export function WebMCP() {
  const router = useRouter();
${i18n ? '  const { locale } = useI18n();\n' : ''}
  useEffect(() => {
    const context = document.modelContext;
    if (!context) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const client = ${isStatic ? 'staticClient' : 'fetchClient'}(${i18n ? '{ locale }' : ''});

    const tools: ModelContextTool<never>[] = [
      {
        name: 'search_docs',
        title: 'Search Docs',
        description: 'Search the docs, returns matching pages and headings with their URLs',
        inputSchema: {
          type: 'object',
          properties: { query: { type: 'string' } },
          required: ['query'],
        },
        annotations: { readOnlyHint: true },
        async execute({ query }: { query: string }) {
          return client.search(query);
        },
      },
      {
        name: 'list_pages',
        title: 'List Pages',
        description: 'List all docs pages with links to their Markdown, read them with read_page',
        annotations: { readOnlyHint: true },
        async execute(_, { signal }) {
          return fetchText('/llms.txt', signal);
        },
      },
      {
        name: 'read_page',
        title: 'Read Page',
        description: 'Read a docs page as Markdown by its URL, or a Markdown file from list_pages',
        inputSchema: {
          type: 'object',
          properties: { url: { type: 'string' } },
          required: ['url'],
        },
        annotations: { readOnlyHint: true },
        async execute({ url }: { url: string }, { signal }) {
          // search results have the hash of a heading
          const path = url.replace(/[?#].*$/, '');
          return fetchText(/\\.(md|txt)$/.test(path) ? path : \`${prefix}\${path}.md\`, signal);
        },
      },
      {
        name: 'open_page',
        title: 'Open Page',
        description: 'Navigate to a docs page by its URL',
        inputSchema: {
          type: 'object',
          properties: { url: { type: 'string' } },
          required: ['url'],
        },
        async execute({ url }: { url: string }) {
          await router.push(url);
          return \`opened \${url}\`;
        },
      },
    ];

    for (const tool of tools) {
      context.registerTool(tool, options).catch((error: unknown) => {
        // the cleanup aborts pending registrations, like in Strict Mode
        if (error !== controller.signal.reason) console.error(error);
      });
    }

    return () => controller.abort();
  }, [router${i18n ? ', locale' : ''}]);

  return null;
}
`;

export const webmcp: Feature = {
  id: 'webmcp',
  title: 'WebMCP',
  description:
    'expose tools to AI agents in the browser (experimental): search, read and open docs pages',
  requires: [docs, llms],
  supports: requiresMarkdown,
  async apply(ctx) {
    const { cwd, baseDir, i18n } = ctx.project;
    await ctx.write(
      path.join(baseDir, 'components/webmcp.tsx'),
      component({
        static: ctx.project.static,
        i18n: i18n !== null,
        prefix: internalPrefix(ctx.project),
      }),
    );

    await editOrNote(
      ctx,
      await findSource(cwd, baseDir, '<RootProvider'),
      (file) => {
        if (file.code.includes('<WebMCP')) return;
        const element = findJsxElement(file, 'RootProvider');
        if (!element) return false;
        appendJsxChildren(file, element, '<WebMCP />');
        addImport(file, { from: '@/components/webmcp', named: ['WebMCP'] });
      },
      'Render `<WebMCP />` from `@/components/webmcp` inside `<RootProvider />`.',
    );

    ctx.note(
      'WebMCP is experimental, test it with the `#enable-webmcp-testing` flag of Chrome. The `search_docs` tool uses the search API route, see https://fumadocs.dev/docs/integrations/llms#webmcp.',
    );
  },
};

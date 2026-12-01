import { McpServer } from '@modelcontextprotocol/server';
import { registerSearchTool, registerSourceTools } from 'fumadocs-core/mcp';
import { asMarkdown } from 'fumadocs-core/server';
import { getPageComponents } from '@/components/mdx/page';
import { i18n } from '@/lib/i18n';
import { docsLlms } from '@/lib/llms';
import { search } from '@/lib/search';
import { source } from '@/lib/source';
import { docsPage, docsSource, row, url } from '../../markdown';
import { fine, heavy, Section } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { copy } from '../../content';
import { pose } from './pose';
import { Reader } from './reader';

const { title, body } = copy.agents;

class Tools extends McpServer {
  count = 0;
  override registerTool(...args: Parameters<McpServer['registerTool']>) {
    this.count++;
    return super.registerTool(...args);
  }
}

const tools = new Tools({ name: 'fumadocs', version: '1.0.0' });
registerSourceTools(tools, source, docsLlms);
registerSearchTool(tools, search);

const files = ['/llms.txt', '/llms-full.txt'];

const shown = '/docs/ui/components/banner';

const guide = '/docs/cli/create-fumadocs-app';

async function countProviders() {
  const row = /^\| `--ai-chat <name>` +\|(.+)$/m.exec(await docsSource(guide))?.[1];
  const providers = row?.match(/`[^`]+`/g);
  if (!providers) throw new Error(`no --ai-chat option in ${guide}`);
  return providers.length;
}

export async function Agents() {
  if (asMarkdown()) {
    const links: string[] = [];
    for (const file of files) links.push(`[${file.slice(1)}](${url(file)})`);
    return row(copy.agents, links.join(', '));
  }

  const page = docsPage(shown);
  if (page.type !== 'docs') throw new Error(`no docs page at ${shown}`);
  const [markdown, { body: Mdx }, providers] = await Promise.all([
    docsLlms.page(page),
    page.data.load(),
    countProviders(),
  ]);

  return (
    <Section
      id="agents"
      layout="portrait"
      title={title}
      body={body}
      metrics={[
        { value: tools.count, label: 'MCP tools', href: '/docs/next/integrations/llms#mcp-server' },
        {
          value: providers,
          label: 'AI chat providers',
          href: '/docs/next/integrations/llms#ask-ai',
        },
      ]}
      emblem={
        <>
          <path d="M52 16A36 36 0 0 0 52 88Z" fill="currentColor" />
          <path d="M60 34H81M60 46H85M60 58H85M60 70H81" {...heavy} />
          <path d="M52 4V100" {...fine} />
        </>
      }
      marks={{
        under: `${shown.slice(shown.lastIndexOf('/') + 1)}.md`,
        sides: ['get_page', 'search'],
      }}
      closure={
        <p className="flex gap-x-6">
          {files.map((file) => (
            <a key={file} href={file} className="hover:underline hover:underline-offset-4">
              {file}
            </a>
          ))}
        </p>
      }
    >
      <Stage set="agents">
        <Reader
          wide={pose.wide}
          tall={pose.tall}
          path={`${shown}.md`}
          size={`${new TextEncoder().encode(markdown).length.toLocaleString('en')} B`}
          markdown={markdown}
          page={
            <div className="prose text-fd-foreground/90">
              <h1 className="text-[1.75em] font-semibold">{page.data.title}</h1>
              <p className="text-lg text-fd-muted-foreground">{page.data.description}</p>
              <Mdx components={getPageComponents(page)} />
            </div>
          }
        />
      </Stage>
    </Section>
  );
}

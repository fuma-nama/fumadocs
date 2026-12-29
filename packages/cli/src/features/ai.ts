import path from 'node:path';
import type { ImportDeclaration } from '@babel/types';
import type { Feature, FeatureContext } from '@/features';
import { findSource, requiresMarkdown } from './utils';
import { docs } from './docs';

interface Provider {
  label: string;
  hint: string;
  env: string;
  /** where to get the API key */
  guide?: string;
  /** code of the installed chat route, when it reads the pages of `source` */
  route?: string;
}

const providers = {
  openrouter: {
    label: 'AI SDK',
    hint: 'default to OpenRouter',
    env: 'OPENROUTER_API_KEY',
    route: 'createSearchServer',
  },
  factory: {
    label: 'Factory Cloud',
    hint: 'hosted by Fumadocs, model included, API key required',
    env: 'FACTORY_API_KEY',
    guide: 'https://factory.fumadocs.dev/docs/ai-chat',
    route: 'factory.chat(',
  },
  llmgateway: {
    label: 'LLMGateway',
    hint: 'open-source LLM gateway, API key required',
    env: 'LLM_GATEWAY_API_KEY',
    route: 'createSearchServer',
  },
  inkeep: { label: 'Inkeep AI', hint: 'API key required', env: 'INKEEP_API_KEY' },
} satisfies Record<string, Provider>;

export type AIProvider = keyof typeof providers;

export const ai = {
  id: 'ai',
  title: 'AI Chat',
  description: 'Ask AI dialog for your docs',
  requires: [docs],
  options: {
    provider: {
      message: 'Choose an AI provider',
      choices: Object.entries(providers).map(([value, { label, hint }]) => ({
        value: value as AIProvider,
        label,
        hint,
      })),
    },
  },
  supports: (project) => {
    if (project.static) return 'AI chat requires a server to run the chat route handler.';
    // the search index of the chat route reads the processed Markdown of collections, it skips pages of other sources
    return project.source.collections === null || requiresMarkdown(project);
  },
  async apply(ctx, { provider }) {
    const { cwd, baseDir, info, config, source, framework, packageJson } = ctx.project;
    const { env, guide, route }: Provider = providers[provider];
    await ctx.install(`ai/${provider}`);
    ctx.env(env, '');
    if (source.dynamic && route) await readDynamicSource(ctx, route);

    // e.g. `./components` -> `@/components/ai/layout`
    const clientLayoutImport = `@/${path.posix.join(config.aliases.componentsDir, 'ai/layout')}`;
    // Astro renders docs pages in a React island, from its components
    const layout = await findSource(
      cwd,
      framework === 'astro' ? baseDir : path.join(baseDir, info.routesDir),
      '<DocsLayout',
    );
    let layoutModule: string | undefined;
    let wired = false;

    if (layout !== undefined) {
      await ctx.source(layout, (file) => {
        wired = file.code.includes(`'${clientLayoutImport}'`);
        // `aiChat` takes client state, render the layout from a client component
        const declaration =
          !wired &&
          file.program.body.find(
            (node): node is ImportDeclaration =>
              node.type === 'ImportDeclaration' &&
              node.importKind !== 'type' &&
              /^fumadocs-ui\/layouts\/(docs|notebook|glass|spacious)$/.test(node.source.value) &&
              node.specifiers.length === 1 &&
              node.specifiers[0].local.name === 'DocsLayout',
          );
        if (!declaration) return;

        layoutModule = declaration.source.value;
        file.s.overwrite(
          declaration.source.start!,
          declaration.source.end!,
          `'${clientLayoutImport}'`,
        );
      });
    }

    if (layoutModule) {
      await ctx.write(
        path.join(baseDir, config.aliases.componentsDir, 'ai/layout.tsx'),
        clientLayout(layoutModule),
      );
    } else if (!wired) {
      ctx.note(
        'Pass the AI chat to your docs layout, see https://fumadocs.dev/docs/integrations/llms#ask-ai.',
      );
    }
    ctx.note(`Set ${env} in \`.env.local\`${guide ? `, see ${guide}` : ''}.`);
    // docs sites that Factory updates have it there
    if (provider === 'factory' && packageJson.devDependencies?.['@fumadocs/factory'])
      ctx.note(
        'Move `@fumadocs/factory` to `dependencies`, the chat route needs it in production.',
      );
  },
} satisfies Feature<{ provider: AIProvider }>;

/** a client component rendering the docs layout with the installed chat */
function clientLayout(layoutModule: string) {
  // Glass and Spacious layouts have their own trigger
  const trigger = /\/(docs|notebook)$/.test(layoutModule);

  return `'use client';
import { DocsLayout as Layout, type DocsLayoutProps } from '${layoutModule}';
import { AIChat, AIChatPanel,${trigger ? ' AIChatTrigger,' : ''} useAIChat } from './search';

export function DocsLayout(props: DocsLayoutProps) {
  return (
    <AIChat>
      <ChatLayout {...props} />${trigger ? '\n      <AIChatTrigger />' : ''}
    </AIChat>
  );
}

function ChatLayout(props: DocsLayoutProps) {
  const { open, setOpen } = useAIChat();

  return <Layout {...props} aiChat={{ open, onOpenChange: setOpen, panel: <AIChatPanel /> }} />;
}
`;
}

/** the installed chat route reads the pages of a static `source`, runtime sources resolve on demand */
async function readDynamicSource(ctx: FeatureContext, code: string) {
  const { cwd, baseDir } = ctx.project;
  const route = await findSource(cwd, baseDir, code);
  const edited =
    route !== undefined &&
    (await ctx.source(route, (file) => {
      file.s.replaceAll(
        "import { source } from '@/lib/source';",
        "import { getSource } from '@/lib/source';",
      );
      file.s.replaceAll('source.getPage', '(await getSource()).getPage');
      file.s.replaceAll('createFromSource(source)', 'createFromSource(getSource)');
      // every page of a runtime source carries its Markdown
      file.s.replaceAll("      if (!('getText' in page.data)) return null;\n\n", '');
      file.s.replaceAll("if (!page || !('getText' in page.data)) return;", 'if (!page) return;');
      file.s.replaceAll("await page.data.getText('processed')", 'page.data.content');
    }));

  if (!edited)
    ctx.note(
      'Read pages from `getSource()` in the chat route, with their Markdown in `page.data.content`.',
    );
}

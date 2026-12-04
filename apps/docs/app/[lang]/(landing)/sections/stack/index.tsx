import { useId } from 'react';
import { asMarkdown } from 'fumadocs-core/server';
import { AppWindow, FileText, Languages } from 'lucide-react';
import { ja } from '@fumadocs/language/ja';
import { zhCN } from '@fumadocs/language/zh-cn';
import { zhTW } from '@fumadocs/language/zh-tw';
import { type Framework, frameworks, isFramework } from '@/lib/framework';
import { i18n } from '@/lib/i18n';
import { source } from '@/lib/source';
import { docsPage, row, shell, url } from '../../markdown';
import { fine, Section } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { copy } from '../../content';
import { Command } from '../../ui/command';
import { Board, type Combination, type Row } from './board';

const { title, body } = copy.stack;

const init = 'npx @fumadocs/cli init';

interface Source {
  name: string;
  guides: Partial<Record<Framework, string>>;
}

/** the row's sign, also the hero's for fitting your stack: three reels, one turned */
export function Emblem() {
  const id = useId();
  return (
    <>
      <clipPath id={id}>
        <circle cx={52} cy={52} r={36} />
      </clipPath>
      <g clipPath={`url(#${id})`} fill="currentColor">
        <rect x={0} y={16} width={104} height={21} />
        <rect x={0} y={67} width={104} height={21} />
      </g>
      <g clipPath={`url(#${id})`} fill="currentColor" transform="translate(14 0)">
        <rect x={0} y={42} width={104} height={20} />
      </g>
      <path d="M52 4V100" {...fine} />
    </>
  );
}

export function Stack() {
  // Fumadocs MDX and Content Collections have docs of their own, and Astro uses its own content
  // collections instead of either. `skip` leaves out the guide to build your own, the Sätteri
  // compiler of Local Markdown and the Python docgen, which generates API references rather than
  // holding content.
  const vite = docsPage('/docs/mdx/vite').url;
  const collections = docsPage('/docs/headless/content-collections').url;
  const sources: Source[] = [
    {
      name: 'Fumadocs MDX',
      guides: {
        next: docsPage('/docs/mdx/next').url,
        'react-router': vite,
        'tanstack-start': vite,
        waku: vite,
      },
    },
    {
      name: 'Content Collections',
      guides: {
        next: collections,
        'react-router': collections,
        'tanstack-start': collections,
        waku: collections,
      },
    },
  ];
  const skip = ['custom', 'satteri-local-md', 'python'];
  const guides = new Map<string, Source>();
  for (const item of source.getPages(i18n.defaultLanguage)) {
    const [framework, group, kind, id] = item.slugs;
    if (item.slugs.length !== 4 || group !== 'integrations' || kind !== 'content') continue;
    if (!isFramework(framework) || skip.includes(id)) continue;
    let entry = guides.get(id);
    if (!entry) {
      entry = { name: item.data.title ?? id, guides: {} };
      guides.set(id, entry);
      sources.push(entry);
    }
    entry.guides[framework] = item.url;
  }

  const languages = [ja(), zhCN(), zhTW()];

  if (asMarkdown()) {
    const link = (name: string, href: string) => `[${name}](${url(href)})`;
    const lists: Record<string, string[]> = {
      Frameworks: [],
      'Content sources': [],
      'UI languages': [],
    };
    for (const item of frameworks)
      lists.Frameworks.push(link(item.name, `/docs/${item.value}/manual-installation`));
    // each source to its first guide, Next.js's
    for (const item of sources)
      lists['Content sources'].push(link(item.name, Object.values(item.guides)[0]));
    for (const item of languages)
      lists['UI languages'].push(
        link(item.value.displayName!, '/docs/ui/translations#language-packs'),
      );
    const lines: string[] = [];
    for (const [label, links] of Object.entries(lists))
      lines.push(`- ${label}: ${links.join(', ')}`);
    return row(copy.stack, lines.join('\n'), shell(init));
  }

  // frameworks and languages step together (5 and 3, so every pair comes once in 15)
  const combinations: Combination[] = [];
  for (let i = 0, at = -1; i < frameworks.length * languages.length; i++) {
    const framework = frameworks[i % frameworks.length].value;
    do at = (at + 1) % sources.length;
    while (!sources[at].guides[framework]);
    combinations.push({
      at: [i % frameworks.length, at, i % languages.length],
      href: [
        docsPage(`/docs/${framework}/manual-installation`).url,
        sources[at].guides[framework]!,
        docsPage(`/docs/${framework}/internationalization`).url,
      ],
    });
  }

  const rows: Row[] = [
    {
      label: 'Framework',
      icon: <AppWindow />,
      reel: frameworks.map((item) => ({ name: item.name })),
    },
    {
      label: 'Content source',
      icon: <FileText />,
      reel: sources.map((item) => ({ name: item.name })),
    },
    {
      label: 'UI language',
      icon: <Languages />,
      reel: languages.map((item) => ({ name: item.value.displayName!, lang: item.name })),
    },
  ];

  return (
    <Section
      id="stack"
      layout="start"
      title={title}
      body={body}
      metrics={[
        { value: frameworks.length, label: 'frameworks', href: '/docs' },
        {
          value: sources.length,
          label: 'content sources',
          href: '/docs/next/integrations/content',
        },
      ]}
      emblem={<Emblem />}
      marks={{ under: '@fumadocs/cli', sides: ['next', 'astro'] }}
      closure={<Command command={init} />}
    >
      <Stage set="stack">
        <Board rows={rows} combinations={combinations} />
      </Stage>
    </Section>
  );
}

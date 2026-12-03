import { readFile } from 'node:fs/promises';
import type { CSSProperties, ReactNode } from 'react';
import Link from 'next/link';
import 'katex/dist/katex.min.css';
import katex from 'katex';
import { asMarkdown } from 'fumadocs-core/server';
import { defineI18n } from 'fumadocs-core/i18n';
import { defineCollections } from 'fumadocs-mdx/macro';
import { pageSchema } from 'fumadocs-core/source/schema';
import { createFileSystemGeneratorCache, createGenerator } from 'fumadocs-typescript';
import { remarkAutoTypeTable } from '@fumadocs/satteri/remark-auto-type-table';
import { i18nProvider, uiTranslations } from 'fumadocs-ui/i18n';
import { I18nProvider } from 'fumadocs-ui/contexts/i18n';
import { TypeTable } from 'fumadocs-ui/components/type-table';
import { InlineTOC } from 'fumadocs-ui/components/inline-toc';
import { File, Files, Folder } from 'fumadocs-ui/components/files';
import {
  LanguageSelect,
  LanguageSelectText,
} from 'fumadocs-ui/layouts/shared/slots/language-select';
import { ChevronDown, Languages } from 'lucide-react';
import { ja } from '@fumadocs/language/ja';
import { BlogCard } from '@/components/blog';
import { Mermaid } from '@/components/mdx/mermaid';
import { ServerCodeBlock } from '@/components/server-codeblock';
import { buildSchema, printType } from 'graphql';
import { getPosts } from '@/lib/blog';
import { cn } from '@/lib/cn';
import { onPageFeedbackAction } from '@/lib/github';
import { graphql } from '@/lib/graphql';
import { apiHighlighter } from '@/lib/highlighter';
import { i18n } from '@/lib/i18n';
import { getPageImageUrl } from '@/lib/metadata';
import { blogAuthors, blogLoader, source } from '@/lib/source';
import { GET as feed } from '@/app/blog/rss.xml/route';
import { docsPage, row, url } from '../../markdown';
import { fine, heavy, Section, text } from '../../ui/story';
import { copy, integrations } from '../../content';
import { AsyncAPIPreview, Console, type Feature, FeedbackPreview, StoryPreview } from './console';

const { title, body } = copy.features;

const tables = defineCollections({
  type: 'doc',
  dir: 'app/[lang]/(landing)/sections/features/planet',
  compiler: 'satteri',
  schema: pageSchema,
  satteriOptions: {
    rehypeCodeOptions: false,
    mdastPlugins: [
      remarkAutoTypeTable({
        generator: createGenerator({
          cache: createFileSystemGeneratorCache('.next/cache/fumadocs-typescript'),
        }),
        highlighter: apiHighlighter,
      }),
    ],
  },
});

async function loadLanguages() {
  const translations = defineI18n({ languages: ['en', 'ja'], defaultLanguage: 'en' })
    .translations()
    .extend(uiTranslations())
    .preset('ja', ja());
  const guide = docsPage('/docs/next/internationalization');
  const local = source.getPage(guide.slugs, 'ja');
  if (local?.type !== 'docs')
    throw new Error('the internationalization guide has no Japanese page');
  const { toc } = await local.data.load();
  return (
    <I18nProvider {...i18nProvider(translations, 'ja')}>
      <div lang="ja" data-pad=":scope > button, h1" className="flex flex-col gap-4">
        <LanguageSelect variant="secondary" className="self-start bg-fd-secondary/50">
          <Languages className="size-4.5" />
          <LanguageSelectText />
          <ChevronDown className="ms-2 size-3.5" />
        </LanguageSelect>
        <h1 className="text-3xl font-semibold">{local.data.title}</h1>
        <InlineTOC items={toc} defaultOpen />
      </div>
    </I18nProvider>
  );
}

function feedback() {
  return (
    <div
      data-pad=".border-y p, .border-y > div > button:first-of-type, form button"
      className="flex h-full flex-col justify-center"
    >
      <FeedbackPreview onSendAction={onPageFeedbackAction} />
    </div>
  );
}

function staticOutput() {
  const pages: string[] = [];
  for (const item of source.getPages(i18n.defaultLanguage)) {
    if (item.slugs[0] !== 'next' || item.slugs.length !== 2) continue;
    pages.push(`${item.slugs[1]}.html`);
    if (pages.length === 2) break;
  }
  return (
    <Files
      data-pad=":scope > div > button, :scope > div > div > div > div:nth-child(-n+3) > button"
      className="not-prose my-0"
    >
      <Folder name="out" defaultOpen>
        <Folder name="_next" />
        <Folder name="api" defaultOpen>
          <File name="search" />
        </Folder>
        <Folder name="docs" defaultOpen>
          <Folder name="next" defaultOpen>
            {pages.map((name) => (
              <File key={name} name={name} />
            ))}
          </Folder>
        </Folder>
        <File name="index.html" />
      </Folder>
    </Files>
  );
}

async function graphqlType(name: string) {
  const type = buildSchema((await graphql.getSchema('store')).sdl).getType(name);
  if (!type) throw new Error(`no type ${name} in the GraphQL schema`);
  return (
    <div data-pad=".line:first-child">
      <ServerCodeBlock code={printType(type)} lang="graphql" />
    </div>
  );
}

function asyncapiOperation() {
  for (const item of source.getPages(i18n.defaultLanguage)) {
    if (item.type === 'asyncapi')
      return (
        <div data-pad=".min-h-11 > span:first-child, .min-h-11 > div:nth-child(2), .h-9 > button">
          <AsyncAPIPreview
            {...item.data.getAsyncAPIPageProps()}
            showTitle={false}
            showDescription={false}
          />
        </div>
      );
  }
  throw new Error('no AsyncAPI page in the docs');
}

async function loadFeatures(): Promise<Feature[]> {
  const posts = getPosts(blogLoader.getPages(), blogAuthors);
  const og = docsPage('/docs/next/integrations/og');
  // without its build date: the time it was served, not content
  const rss: string[] = [];
  for (const line of (await feed().text()).split('\n')) {
    if (rss.length === 0 && !line.includes('<channel>')) continue;
    if (!line.includes('<lastBuildDate>')) rss.push(line.slice(4));
    if (rss.length === 12) break;
  }
  const Table = tables.entries[0].body;
  // from the app's root, like the collection's `dir`
  const file = await readFile('app/[lang]/(landing)/sections/features/planet/planet.tsx', 'utf8');
  const props: string[] = [];
  for (const line of file.split('\n')) {
    if (props.length === 0 && !line.startsWith('export interface')) continue;
    if (!line.trimStart().startsWith('/**')) props.push(line);
    if (line === '}') break;
  }

  return [
    {
      name: 'Internationalization',
      line: 'Your pages in several languages, with a switcher for readers.',
      href: docsPage('/docs/next/internationalization').url,
      preview: await loadLanguages(),
    },
    {
      name: 'OG images',
      line: integrations.og,
      href: og.url,
      preview: (
        <div className="flex h-full items-center">
          {/* React preloads every image a server component renders unless it's lazy or low
              priority, and this one shows only once chosen. Safari never loads a lazy image in
              the pane's 3D pose. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- generated by the docs, one per page */}
          <img
            src={getPageImageUrl(og).url}
            alt={`The preview image of "${og.data.title}"`}
            width={1200}
            height={630}
            fetchPriority="low"
            data-pad=""
            className="h-auto w-full rounded-lg border"
          />
        </div>
      ),
    },
    {
      name: 'Blog',
      line: integrations.blog,
      href: docsPage('/docs/next/integrations/blog').url,
      preview: (
        <div
          data-pad=":scope > a:first-child img, :scope > a:first-child p"
          className="grid grid-cols-2 gap-3"
        >
          {posts.slice(0, 4).map((post) => (
            <BlogCard key={post.url} post={post} />
          ))}
        </div>
      ),
    },
    {
      name: 'RSS',
      line: 'A feed that tells subscribers about your new posts.',
      href: docsPage('/docs/next/guides/rss').url,
      preview: (
        <div data-pad=".line:first-child">
          <ServerCodeBlock code={rss.join('\n')} lang="xml" />
        </div>
      ),
    },
    {
      name: 'Feedback',
      line: integrations.feedback,
      href: docsPage('/docs/next/integrations/feedback').url,
      preview: feedback(),
    },
    {
      name: 'Math',
      line: 'Formulas in your Markdown, typeset with KaTeX.',
      href: docsPage('/docs/next/markdown/math').url,
      preview: (
        <div
          data-pad=".katex-display:first-child .katex-html"
          className="grid h-full content-center gap-2 text-2xl"
          dangerouslySetInnerHTML={{
            __html:
              katex.renderToString(
                String.raw`\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}`,
                { displayMode: true },
              ) +
              katex.renderToString(
                String.raw`\hat{f}(\xi) = \int_{-\infty}^{\infty} f(x)\, e^{-2\pi i x \xi}\, dx`,
                { displayMode: true },
              ),
          }}
        />
      ),
    },
    {
      name: 'Mermaid',
      line: 'Diagrams written as text, drawn in your theme.',
      href: docsPage('/docs/next/markdown/mermaid').url,
      preview: (
        <div data-pad="svg" className="flex h-full flex-col justify-center">
          <Mermaid
            chart={`graph TD
  A[Content] --> B[Source]
  B --> C[Page tree]
  B --> D[Search]`}
          />
        </div>
      ),
    },
    {
      name: 'Story',
      line: integrations.story,
      href: docsPage('/docs/next/integrations/story').url,
      preview: (
        <div data-pad="figure">
          <StoryPreview />
        </div>
      ),
    },
    {
      name: 'TypeScript',
      line: 'Type tables generated from your types, so they never go out of date.',
      href: docsPage('/docs/next/markdown/typescript').url,
      // the table wide enough for its type column, the pane crops its long unions
      preview: (
        <div className="flex flex-col gap-3">
          {/* long unions wrap under their member */}
          <div
            data-pad=".line:first-child"
            className="[&_.line]:ps-[2ch] [&_.line]:-indent-[2ch] [&_pre]:w-auto [&_pre]:whitespace-pre-wrap"
          >
            <ServerCodeBlock code={props.join('\n')} lang="ts" />
          </div>
          <div className="w-[600px] *:my-0">
            <Table components={{ TypeTable }} />
          </div>
        </div>
      ),
    },
    {
      name: 'GraphQL',
      line: integrations.graphql,
      href: docsPage('/docs/next/integrations/graphql').url,
      preview: await graphqlType('Customer'),
    },
    {
      name: 'AsyncAPI',
      line: integrations.asyncapi,
      href: docsPage('/docs/next/integrations/asyncapi').url,
      preview: asyncapiOperation(),
    },
    {
      name: 'Static export',
      line: 'Plain files you can host anywhere, with search that needs no server.',
      href: docsPage('/docs/next/deploying/static').url,
      preview: staticOutput(),
    },
  ];
}

// the content sources are Stack's to count
const moons: { id: string; name: string; href: string; line: string }[] = [];
for (const item of source.getPages(i18n.defaultLanguage)) {
  const [framework, group, id] = item.slugs;
  // a folder's guide is its index, the page whose slugs end at the entry
  if (
    framework !== 'next' ||
    group !== 'integrations' ||
    id === 'content' ||
    item.slugs.length !== 3
  )
    continue;
  const line = integrations[id];
  if (!line) throw new Error(`no line for the integration ${id} in content.ts`);
  moons.push({ id, name: item.data.title ?? id, href: item.url, line });
}

const signs: Record<string, ReactNode> = {
  openapi: (
    <>
      <path d="M48 18A34 34 0 0 0 48 86Z" fill="currentColor" />
      <path d="M56 18A34 34 0 0 1 56 86" {...fine} />
      <path d="M64 52H78" {...heavy} />
    </>
  ),
  asyncapi: (
    <>
      <clipPath id="moon-asyncapi">
        <circle cx={52} cy={52} r={34} />
      </clipPath>
      <g clipPath="url(#moon-asyncapi)" fill="currentColor">
        <rect x={18} y={0} width={18} height={104} />
        <rect x={41} y={0} width={13} height={104} />
        <rect x={58} y={0} width={9} height={104} />
        <rect x={71} y={0} width={6} height={104} />
        <rect x={80} y={0} width={6} height={104} />
      </g>
      <path d="M4 52H100" {...fine} />
    </>
  ),
  graphql: (
    <>
      <clipPath id="moon-graphql">
        <circle cx={52} cy={52} r={34} />
      </clipPath>
      <g clipPath="url(#moon-graphql)" fill="currentColor">
        <rect x={0} y={0} width={43} height={104} />
        <rect x={61} y={0} width={43} height={104} />
      </g>
      <g clipPath="url(#moon-graphql)" fill="currentColor" transform="translate(0 14)">
        <rect x={47} y={0} width={10} height={104} />
      </g>
      <path d="M52 4V100" {...fine} />
    </>
  ),
  blog: (
    <>
      <circle cx={40} cy={40} r={28} {...fine} />
      <circle cx={62} cy={62} r={32} fill="var(--paper)" />
      <circle cx={62} cy={62} r={28} fill="currentColor" />
    </>
  ),
  changelog: (
    <>
      <circle cx={52} cy={52} r={34} fill="currentColor" />
      <circle cx={38} cy={64} r={9} {...heavy} stroke="var(--paper)" />
      <circle cx={44} cy={59} r={20} {...heavy} stroke="var(--paper)" />
      <path d="M90 22A44 44 0 0 1 64 94" {...fine} />
    </>
  ),
  feedback: (
    <>
      <path d="M18 58A34 34 0 0 0 86 58Z" fill="currentColor" />
      <path d="M18 46A34 34 0 0 1 86 46" {...heavy} />
      <path d="M4 52H100" {...fine} />
    </>
  ),
  llms: (
    <>
      <path d="M52 18A34 34 0 0 0 52 86Z" fill="currentColor" />
      <g fill="currentColor">
        <circle cx={62} cy={32} r={3} />
        <circle cx={62} cy={42} r={3} />
        <circle cx={62} cy={52} r={3} />
        <circle cx={62} cy={62} r={3} />
        <circle cx={62} cy={72} r={3} />
        <circle cx={72} cy={32} r={3} />
        <circle cx={72} cy={42} r={3} />
        <circle cx={72} cy={52} r={3} />
        <circle cx={72} cy={62} r={3} />
        <circle cx={72} cy={72} r={3} />
        <circle cx={82} cy={52} r={3} />
      </g>
      <path d="M52 18A34 34 0 0 1 52 86" {...fine} />
    </>
  ),
  og: (
    <>
      <circle cx={38} cy={52} r={28} fill="currentColor" />
      <circle cx={84} cy={52} r={12} fill="currentColor" />
      <path d="M38 24L84 40M38 80L84 64" {...fine} />
    </>
  ),
  story: (
    <>
      <circle cx={52} cy={52} r={30} fill="currentColor" />
      <path d="M58 46L70 34" {...heavy} stroke="var(--paper)" />
      <path d="M22.3 81.7A42 42 0 1 1 81.7 81.7" {...fine} />
    </>
  ),
};

function Orbit() {
  return (
    <nav
      aria-label="Integrations"
      className="pointer-events-none relative mx-auto grid w-full max-w-136 grid-cols-[1fr_2.5rem_1fr] gap-x-2.5 gap-y-2 px-4 max-md:mt-4 sm:gap-x-3 sm:px-(--gutter) xl:h-116 xl:w-168 xl:max-w-none xl:px-0"
    >
      <svg
        aria-hidden
        className="absolute inset-0 hidden size-full opacity-45 xl:block"
        viewBox="0 0 672 464"
      >
        <ellipse cx={336} cy={232} rx={330} ry={150} {...fine} />
      </svg>
      <span
        aria-hidden
        className="absolute inset-y-0 start-1/2 -translate-x-1/2 border-s-(length:--rule) border-ink/45 xl:hidden"
      />
      {moons.map((item, i) => {
        // the first moon at the foot of the axis, then pairs mirrored up both sides
        const angle = ((90 + Math.ceil(i / 2) * 40 * (i % 2 ? 1 : -1)) * Math.PI) / 180;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        // a moon on the flanks hangs its words outward, clear of the orbit's curve
        const side = Math.abs(x) < 0.5 ? 'middle' : x < 0 ? 'start' : 'end';
        // Below `xl` the moons zigzag down the axis: each spans two rows of the nav's grid, its moon
        // in the first and its words over both, so neighbours interleave on opposite sides while
        // the rows grow with the words and no two moons can meet.
        return (
          <Link
            key={item.id}
            href={item.href}
            prefetch={false}
            style={
              { '--x': `${x * 330}px`, '--y': `${y * 150}px`, '--row': i + 1 } as CSSProperties
            }
            className={cn(
              'group/moon relative grid *:pointer-events-auto max-xl:col-span-full max-xl:grid-cols-subgrid max-xl:grid-rows-subgrid max-xl:[grid-row:var(--row)/span_2]',
              'xl:absolute xl:top-[calc(50%+var(--y))] xl:left-[calc(50%+var(--x))] xl:flex xl:w-48 xl:gap-y-2',
              y < 0
                ? 'xl:-translate-y-[calc(100%-1.25rem)] xl:flex-col-reverse'
                : 'xl:-translate-y-5 xl:flex-col',
              side === 'middle' && 'xl:-translate-x-1/2 xl:items-center xl:text-center',
              side === 'start' && 'xl:-translate-x-[calc(100%-1.25rem)] xl:items-end xl:text-end',
              side === 'end' && 'xl:-translate-x-5 xl:items-start xl:text-start',
            )}
          >
            <svg
              aria-hidden
              viewBox="0 0 104 104"
              // drawn small, in the pens' own widths
              className="col-start-2 row-start-1 size-10 shrink-0 overflow-visible rounded-full bg-paper **:[vector-effect:non-scaling-stroke]"
            >
              {signs[item.id]}
            </svg>
            <span
              className={cn(
                'row-span-2 row-start-1 grid content-start gap-1 max-xl:mt-3',
                i % 2 ? 'col-start-3' : 'col-start-1 max-xl:text-end',
                // on the flanks, clear of the orbit that leaves the moon on its inner side
                side === 'start' && 'xl:me-6',
                side === 'end' && 'xl:ms-6',
              )}
            >
              <span
                className={cn(
                  text.readout,
                  'group-hover/moon:underline group-hover/moon:underline-offset-4',
                )}
              >
                {item.name}
              </span>
              <span className={cn(text.readout, 'text-balance text-ink-muted')}>{item.line}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/** the row's sign, also the hero's for what Fumadocs brings: a planet and its moon */
export function Emblem() {
  return (
    <>
      <circle cx={52} cy={52} r={47} {...fine} />
      <circle cx={46} cy={58} r={33} fill="currentColor" />
      <circle cx={74} cy={31} r={15} fill="var(--paper)" />
      <circle cx={74} cy={31} r={11} fill="currentColor" />
    </>
  );
}

export async function Features() {
  const features = await loadFeatures();

  if (asMarkdown()) {
    const lines: string[] = [];
    for (const item of features) lines.push(`- [${item.name}](${url(item.href)}): ${item.line}`);
    return row(copy.features, lines.join('\n'));
  }

  return (
    <Section
      id="features"
      layout="panorama"
      title={title}
      body={body}
      metrics={[{ value: moons.length, label: 'integrations', href: '/docs/next' }]}
      around={<Orbit />}
      emblem={<Emblem />}
      marks={{ under: 'fumadocs', sides: ['i18n', 'og'] }}
    >
      <Console features={features} />
    </Section>
  );
}

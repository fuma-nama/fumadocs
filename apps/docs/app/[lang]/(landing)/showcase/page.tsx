import { type CSSProperties, Fragment, type ReactNode } from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import { asMarkdown } from 'fumadocs-core/server';
import { cn } from '@/lib/cn';
import { createMetadata } from '@/lib/metadata';
import { arrange, blogs, type ShowcaseObject, showcases, vercel } from '@/lib/showcases';
import { block } from '../markdown';
import {
  Band,
  fine,
  footer,
  frame,
  Go,
  Heading,
  heavy,
  Metrics,
  rule,
  sheet,
  Spine,
  text,
} from '../ui/story';
import { Stage } from '../ui/stage';
import { emblem } from '../sections/proof';
import { copy } from '../content';
import { pose } from './pose';
import { Viewer } from './viewer';

const { title } = copy.showcase;
const suggest = 'https://github.com/fuma-nama/fumadocs/discussions/30';

export const metadata: Metadata = createMetadata({
  title: 'Showcase',
  description: 'Docs sites and blogs built with Fumadocs.',
  openGraph: {
    url: 'https://fumadocs.dev/showcase',
  },
  alternates: {
    types: { 'text/markdown': '/showcase.md' },
  },
});

/** the prints' widths, from the page's 5vw margins up to its 1600px measure */
const sizes =
  '(min-width: 1778px) 326px, (min-width: 1280px) calc(22.5vw - 74px), (min-width: 768px) calc(30vw - 32px), calc(45vw - 24px)';

export default function Page() {
  const sites = arrange(showcases);

  if (asMarkdown()) {
    const list: string[] = [];
    for (const site of [...sites.featured, ...sites.shots, ...sites.blank]) list.push(item(site));
    const sdks: string[] = [];
    for (const site of vercel) sdks.push(item(site));
    const posted: string[] = [];
    for (const site of blogs) posted.push(item(site));
    return block`
      # ${title}

      [Suggest your site](${suggest})

      ## ${copy.showcase.vercel}

      ${sdks.join('\n')}

      ## ${copy.showcase.sites}

      ${list.join('\n')}

      ## ${copy.showcase.blogs}

      ${posted.join('\n')}
    `;
  }

  const printed = [...sites.featured, ...sites.shots];

  return (
    <div className="pb-(--section)">
      <section
        id="showcase"
        className={cn(
          frame,
          'grid gap-y-12 pt-8 md:grid-cols-2 md:items-center md:gap-x-8 lg:gap-x-12 xl:gap-x-16',
        )}
      >
        <div className="grid content-start gap-y-10">
          <Heading level={1} small title={title} />
          <Band emblem={emblem}>
            <Metrics
              metrics={[
                { value: showcases.length + vercel.length, label: 'sites', href: '#sites' },
                { value: blogs.length, label: 'blogs', href: '#blogs' },
              ]}
              className="self-center"
            />
          </Band>
          <div className={footer}>
            <Go href={suggest} target="_blank" rel="noreferrer noopener">
              Suggest your site
            </Go>
          </div>
        </div>
        <Stage set="showcase" className="sm:max-md:max-w-[30rem]">
          <Viewer wide={pose.wide} tall={pose.tall} sites={sites.featured} />
        </Stage>
      </section>

      {/* the third past the band's axis */}
      <List id="vercel" className="[--row-gap:2rem] xl:[&>li:nth-child(3)]:col-start-4">
        {vercel.map((site) => (
          <Print key={site.url} site={site} />
        ))}
      </List>

      <List id="sites" className="[--row-gap:3rem] xl:[--row-gap:3.5rem]">
        {/* four tracks to a row of prints. The sites without a screenshot start a row, as one
            beside a screenshot would have empty paper above its name. */}
        <Spine
          id="sites"
          rows={(Math.ceil(printed.length / 4) + Math.ceil(sites.blank.length / 4)) * 4}
          marks={{
            under: 'every site',
            sides: [printed[0].name, printed[printed.length - 1].name],
          }}
          emblem={
            <>
              <circle cx={32} cy={32} r={18} fill="currentColor" />
              <circle cx={72} cy={32} r={18} {...heavy} />
              <path d="M32 54A18 18 0 0 0 32 90Z" fill="currentColor" />
              <circle cx={32} cy={72} r={18} {...fine} />
              <circle cx={72} cy={72} r={18} {...fine} />
            </>
          }
          className="pb-(--row-gap)"
        />
        {printed.map((site) => (
          <Print key={site.url} site={site} />
        ))}
        {sites.blank.map((site, i) => (
          <Print key={site.url} site={site} className={cn(i === 0 && 'col-start-1')} />
        ))}
      </List>

      <List id="blogs" className="[--row-gap:2rem] xl:[&>li:nth-child(3)]:col-start-4">
        {blogs.map((site) => (
          <Print key={site.url} site={site} />
        ))}
      </List>
    </div>
  );
}

/** a sheet of prints under a rule, named by a readout */
function List({
  id,
  className,
  children,
}: {
  id: Exclude<keyof typeof copy.showcase, 'title'>;
  /** the sheet's `--row-gap` and placements */
  className: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={cn(frame, 'pt-16 xl:pt-20')}>
      <div className={cn(rule, 'grid gap-y-8 pt-5')}>
        <h2 className={cn(text.readout, '[text-box:trim-both_cap_alphabetic]')}>
          {copy.showcase[id]}
        </h2>
        <ul className={cn('grid grid-cols-2 gap-x-4 md:grid-cols-3 md:gap-x-6', sheet, className)}>
          {children}
        </ul>
      </div>
    </section>
  );
}

/**
 * Four tracks shared with its row (a subgrid) keep a row's names, kinds and domains on one line
 * each. Its list sets the space under a row as `--row-gap`, as a grid's own gap would also fall
 * between a print's tracks. Only the screenshot and the name are the link, so the readouts stay
 * selectable.
 */
function Print({ site, className }: { site: ShowcaseObject; className?: string }) {
  return (
    <li className={cn('row-span-4 grid grid-rows-subgrid pb-(--row-gap)', className)}>
      <a
        href={site.url}
        target="_blank"
        rel="noreferrer noopener"
        className="group row-span-2 grid grid-rows-subgrid outline-offset-4 outline-orange focus-visible:outline-2"
      >
        {site.image ? (
          <span className="relative mb-4 block p-2">
            <span aria-hidden className="absolute inset-0 opacity-45" style={corners} />
            <span className="relative block aspect-[1.91] overflow-hidden">
              <Image
                src={site.image}
                alt=""
                fill
                sizes={sizes}
                quality={50}
                className="object-cover"
              />
            </span>
          </span>
        ) : (
          <span />
        )}
        <span
          className={cn(
            text.prose,
            '[text-box:trim-both_cap_alphabetic] group-hover:underline group-hover:underline-offset-4',
          )}
        >
          {site.name}
        </span>
      </a>
      <span className={cn(text.readout, 'pt-3 text-ink-muted')}>{site.kind}</span>
      <span className={cn(text.readout, 'pt-1')}>
        <Address url={site.url} />
      </span>
    </li>
  );
}

const corners: CSSProperties = {
  backgroundImage: Array(8).fill('linear-gradient(currentColor,currentColor)').join(','),
  backgroundSize:
    '10px 1.5px,1.5px 10px,10px 1.5px,1.5px 10px,10px 1.5px,1.5px 10px,10px 1.5px,1.5px 10px',
  backgroundPosition:
    'left top,left top,right top,right top,left bottom,left bottom,right bottom,right bottom',
  backgroundRepeat: 'no-repeat',
};

/** wraps only after a dot or a slash, as a domain broken at its hyphen reads as two */
function Address({ url }: { url: string }) {
  const { host, pathname } = new URL(url);
  const parts = (host + pathname.replace(/\/$/, '')).split(/(?<=[./])/);
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      <span className="whitespace-nowrap">{part}</span>
    </Fragment>
  ));
}

function item(site: ShowcaseObject): string {
  return `- [${site.name}](${site.url})${site.kind ? `: ${site.kind}` : ''}`;
}

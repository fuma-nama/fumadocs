import { type CSSProperties, Fragment } from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import { asMarkdown } from 'fumadocs-core/server';
import { cn } from '@/lib/cn';
import { createMetadata } from '@/lib/metadata';
import { arrange, blogs, type ShowcaseObject, showcases, vercel } from '@/lib/showcases';
import { block } from '../markdown';
import { Band, fine, frame, Go, Heading, heavy, Perforation, Sign, text } from '../ui/story';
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

/** the landing rows' columns: from `xl`, two either side of the band's column */
const sheet =
  'grid grid-cols-2 gap-x-4 md:grid-cols-3 md:gap-x-6 xl:grid-cols-[repeat(2,minmax(0,1fr))_8.5rem_repeat(2,minmax(0,1fr))]';
/** the prints' widths, from the page's 5vw margins up to its 1600px measure */
const sizes =
  '(min-width: 1778px) 326px, (min-width: 1280px) calc(22.5vw - 74px), (min-width: 768px) calc(30vw - 32px), calc(45vw - 24px)';

export default function Page() {
  const sites = arrange(showcases);
  const posts = arrange(blogs);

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

      ${list.join('\n')}

      ## ${copy.showcase.vercel}

      ${sdks.join('\n')}

      ## ${copy.showcase.blogs}

      ${posted.join('\n')}
    `;
  }

  const printed = [...sites.featured, ...sites.shots];
  // the band's height in the sheet's tracks, from `xl`: two prints either side of it, four tracks
  // each
  const rows = (Math.ceil(printed.length / 4) + Math.ceil(sites.blank.length / 4)) * 4;

  return (
    <div className="pb-(--section)">
      {/* the hero's order; from `xl` the stage is half a sign short of the page's axis, so the sign
          sits on the axis of the catalogue's band under it */}
      <section
        id="showcase"
        className={cn(
          frame,
          'grid gap-y-12 pt-8 md:gap-y-16 xl:grid-cols-[calc(50%-8rem)_minmax(0,1fr)] xl:gap-x-16',
        )}
      >
        <Stage
          set="showcase"
          className="max-xl:order-last md:max-xl:w-[84%] md:max-xl:justify-self-center"
        >
          <Viewer wide={pose.wide} tall={pose.tall} sites={sites.featured} />
        </Stage>
        <div className="grid content-start gap-y-10 xl:content-between">
          <div className="xl:border-t-(length:--rule) xl:border-ink xl:pt-7">
            <Heading level={1} small title={title} />
          </div>
          <Band
            id="showcase"
            marks={{
              under: 'featured',
              sides: [sites.featured[0].name, sites.featured[sites.featured.length - 1].name],
            }}
            emblem={emblem}
            metrics={[
              { value: showcases.length + vercel.length, label: 'sites', href: '#sites' },
              { value: blogs.length, label: 'blogs', href: '#blogs' },
            ]}
          />
          <div className="border-t-(length:--rule) border-ink pt-4">
            <Go href={suggest} target="_blank" rel="noreferrer noopener">
              Suggest your site
            </Go>
          </div>
        </div>
      </section>

      <section id="vercel" className={cn(frame, 'mt-16 xl:mt-20')}>
        <div className="grid gap-y-8 border-t-(length:--rule) border-ink pt-5">
          <h2 className={cn(text.readout, '[text-box:trim-both_cap_alphabetic]')}>
            {copy.showcase.vercel}
          </h2>
          {/* the third past the band's axis */}
          <ul className={cn(sheet, '[--row-gap:2rem] xl:[&>li:nth-child(3)]:col-start-4')}>
            {vercel.map((site) => (
              <Print key={site.url} site={site} />
            ))}
          </ul>
        </div>
      </section>

      <section id="sites" aria-label="Sites" className={cn(frame, 'pt-(--section)')}>
        <ul className={cn(sheet, '[--row-gap:3rem] xl:[--row-gap:3.5rem]')}>
          <li
            className="relative col-span-full grid justify-items-center gap-y-6 pb-(--row-gap) xl:col-span-1 xl:col-start-3 xl:block xl:[grid-row:1/span_var(--rows)]"
            style={{ '--rows': String(rows) } as CSSProperties}
          >
            <Perforation className="xl:hidden" />
            <span aria-hidden className={cn(rail, '-left-3')} />
            <span aria-hidden className={cn(rail, '-right-3')} />
            <div className="grid justify-items-center xl:sticky xl:top-24 xl:py-2">
              <Sign
                id="sites"
                point="up"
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
              />
            </div>
            <Perforation className="xl:hidden" />
          </li>
          {printed.map((site) => (
            <Print key={site.url} site={site} />
          ))}
          {sites.blank.map((site, i) => (
            <Print key={site.url} site={site} className={cn(i === 0 && 'col-start-1')} />
          ))}
        </ul>
      </section>

      <section id="blogs" className={cn(frame, 'pt-(--section)')}>
        <div className="grid gap-y-8 border-t-(length:--rule) border-ink pt-5">
          <h2 className={cn(text.readout, '[text-box:trim-both_cap_alphabetic]')}>
            {copy.showcase.blogs}
          </h2>
          {/* from `xl` the sign takes no height of its own, so the captions' tracks stay their
              own size, and the row is as tall as the sign */}
          <ul className={cn(sheet, '[--row-gap:2rem] xl:min-h-56 xl:content-start')}>
            <li className="col-span-full grid justify-items-center gap-y-6 pb-(--row-gap) xl:col-span-1 xl:col-start-3 xl:h-0 xl:content-start xl:pb-0 xl:[grid-row:1/span_4]">
              <Perforation className="xl:hidden" />
              <Sign
                id="blogs"
                point="up"
                // the two names short enough to stand up its sides
                marks={{ under: 'blogs', sides: [blogs[1].name, blogs[2].name] }}
                emblem={
                  <>
                    <path d="M10 94L94 10" {...fine} />
                    <circle cx={36} cy={68} r={20} fill="currentColor" />
                    <circle cx={64} cy={40} r={12} {...heavy} fill="var(--paper)" />
                    <circle cx={83} cy={21} r={7} {...fine} fill="var(--paper)" />
                  </>
                }
              />
              <Perforation className="xl:hidden" />
            </li>
            {[...posts.shots, ...posts.blank].map((site) => (
              <Print key={site.url} site={site} />
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

const rail =
  'absolute inset-y-0 hidden w-0 border-l-(length:--rule) opacity-45 [border-image:repeating-linear-gradient(to_bottom,currentColor_0_6px,transparent_6px_11px)_1] xl:block';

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

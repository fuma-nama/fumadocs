import type { ReactNode } from 'react';
import Link from 'next/link';
import { asMarkdown } from 'fumadocs-core/server';
import { flattenTree } from 'fumadocs-core/page-tree';
import ui from 'fumadocs-ui/package.json';
import { cn } from '@/lib/cn';
import { createTree } from '@/components/layout-preview/demo';
import { block, shell, url } from '../../markdown';
import { command, copy, frameworks } from '../../content';
import { fine, Go, Heading, heavy, text } from '../../ui/story';
import { Command } from '../../ui/command';
import * as features from '../features';
import * as layers from '../layers';
import * as stack from '../stack';
import { Machine } from './machine';
import { loadPresets } from './presets';

const emblems: Record<(typeof copy.hero.strengths)[number]['row'], () => ReactNode> = {
  features: features.Emblem,
  layers: layers.Emblem,
  stack: stack.Emblem,
};

export async function Hero() {
  if (asMarkdown()) {
    const names: string[] = [];
    for (const item of frameworks) names.push(`[${item.name}](${url(item.href)})`);
    const strengths: string[] = [];
    for (const item of copy.hero.strengths)
      strengths.push(`- [${item.text}](${url(`/#${item.row}`)})`);
    return block`
      # Fumadocs

      ## ${copy.hero.title}

      ${copy.hero.body}

      ${strengths.join('\n')}

      Runs on ${names.join(', ')}.

      ${shell(command)}

      [Get started](${url('/docs')}).
    `;
  }

  const pages: string[] = [];
  for (const item of flattenTree(createTree('').children)) pages.push(item.url.slice(1));
  // The wordmark's ink fills the grid between its margins: Geist's "Fumadocs" at 700 and
  // -0.055em is 4.5468em of ink, starting 0.074em in. Its line box is cut to its cap height, and
  // to 16% of its x-height (0.536em) over its baseline, where the machine covers it; on a phone,
  // where the print comes first, to its baseline.
  return (
    <section
      id="hero"
      className="@container mx-auto grid w-full max-w-[calc(var(--max)+2*var(--gutter))] px-(--gutter) [--em:calc(100cqw/4.5468)]"
    >
      <h1 className="-ms-[0.074em] mt-[0.035em] -mb-[0.145em] text-(length:--em) leading-none font-bold tracking-[-0.055em] whitespace-nowrap text-orange sm:-mb-[0.2308em]">
        Fumadocs
      </h1>
      {/* the machine's millimetre: a portrait machine 150 mm wide on a phone, the poster's 300 mm
          across the page, on a tablet centred inside the wordmark as on the poster, small enough for
          the first view to reach the action, and beside the print from `lg` a share that leaves the
          print the rows' column, so the heading sets at the rows' size */}
      <div className="relative grid gap-y-[clamp(48px,6vw,96px)] [--mm:calc(100cqw/150)] max-sm:mt-10 sm:[--mm:calc(100cqw/300)] md:max-lg:[--mm:calc(80cqw/300)] lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-x-(--col-gap) lg:[--mm:calc(47cqw/300)] xl:[--mm:calc(54cqw/300)]">
        <Machine
          className="md:max-lg:justify-self-center"
          presets={await loadPresets()}
          pages={pages}
          version={ui.version.split('.', 2).join('.')}
        />
        {/* A row's print with its two rules: one over the heading, under the wordmark, and one over
            the closing line of frameworks. The action follows the paragraph inside the print, and
            from `lg` the closing line sits on the machine's foot. */}
        <div className="grid content-start gap-y-10 max-sm:order-first md:max-lg:grid-cols-2 md:max-lg:gap-y-8 md:max-lg:gap-x-(--col-gap) lg:grid-rows-[auto_1fr] lg:pt-[calc(0.0858*var(--em)+3rem)] xl:gap-y-14">
          <div className="grid content-start gap-y-8 border-t-(length:--rule) border-ink pt-8 md:max-lg:col-span-2 md:max-lg:grid-cols-subgrid xl:gap-y-10 xl:pt-12">
            <Heading title={copy.hero.title} />
            <div className="@container grid max-w-[36em] content-start gap-y-5 md:max-lg:[text-box:trim-start_cap_alphabetic]">
              <p className={text.prose}>{copy.hero.body}</p>
              {/* each strength under its row's sign and a link down to the row, side by side only
                  where no label takes three lines */}
              <ul className="grid gap-x-6 gap-y-2 @lg:grid-cols-3">
                {copy.hero.strengths.map((item) => {
                  const Emblem = emblems[item.row];
                  return (
                    <li key={item.row}>
                      <a
                        href={`#${item.row}`}
                        className="group/strength grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-2.5"
                      >
                        <svg
                          aria-hidden
                          viewBox="0 0 104 104"
                          className="size-8 overflow-visible **:[vector-effect:non-scaling-stroke]"
                        >
                          <Emblem />
                        </svg>
                        <span
                          className={cn(
                            text.readout,
                            'text-balance group-hover/strength:underline group-hover/strength:underline-offset-4',
                          )}
                        >
                          {item.text}
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="flex flex-wrap gap-4 md:max-lg:col-start-2">
              <Go href="/docs">Get started</Go>
              <Command command={command} tone="ink" />
            </div>
          </div>
          <div className="grid grid-cols-[4rem_auto_minmax(0,1fr)] items-center gap-x-6 border-t-(length:--rule) border-ink pt-5 md:max-lg:col-span-2 lg:self-end">
            {/* the banner's emblem, Fumadocs set into the framework under it, in a frame drawn by
                its corners, at the pens' own widths */}
            <div className="relative grid size-16 place-items-center">
              <svg
                aria-hidden
                viewBox="0 0 128 128"
                className="absolute inset-0 size-full opacity-45"
              >
                <path
                  d="M1 13V1H13M115 1H127V13M127 115V127H115M13 127H1V115"
                  {...fine}
                  strokeLinecap="butt"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              <svg aria-hidden viewBox="0 0 104 104" className="size-12 overflow-visible">
                <clipPath id="emblem-hero-frameworks">
                  <rect y={52} width={104} height={52} />
                </clipPath>
                <circle
                  cx={52}
                  cy={52}
                  r={30}
                  fill="currentColor"
                  clipPath="url(#emblem-hero-frameworks)"
                />
                <circle cx={52} cy={52} r={30} {...heavy} vectorEffect="non-scaling-stroke" />
                <path d="M0 52H104" {...fine} vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
            <p className="grid justify-items-start gap-1.5">
              <span className="text-[22px] leading-none font-semibold tracking-[-0.02em] tabular-nums">
                {frameworks.length}
              </span>
              <span className={cn(text.readout, 'text-ink-muted')}>frameworks</span>
            </p>
            <ul className={cn(text.readout, 'grid gap-y-0.5 text-ink-muted')}>
              {frameworks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    prefetch={false}
                    className="hover:text-ink hover:underline hover:underline-offset-4"
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

import type { ReactNode } from 'react';
import Link from 'next/link';
import { asMarkdown } from 'fumadocs-core/server';
import { flattenTree } from 'fumadocs-core/page-tree';
import ui from 'fumadocs-ui/package.json';
import { cn } from '@/lib/cn';
import { headingBreak } from '@/lib/heading';
import { createTree } from '@/components/layout-preview/demo';
import { block, shell, url } from '../../markdown';
import { command, copy, frameworks } from '../../content';
import { Band, fine, frame, Go, Heading, heavy, rule, text } from '../../ui/story';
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
  // The banner's parts at the page's scale: one large object, the machine, crossing the wordmark
  // at its foot, and a small print. Read left to right, the print comes first: a reader learns
  // what Fumadocs is and finds the first action before trying the machine. The machine's
  // millimetre: a portrait machine 150 mm wide on a phone, the landscape 300 mm across the grid,
  // then centred, and from `xl` after the print at a share that leaves the print a narrow
  // column, the print centred on its height.
  return (
    <section
      id="hero"
      className={cn(
        frame,
        '@container grid gap-y-10 pt-8 [--mm:calc(100cqw/150)] sm:[--mm:calc(100cqw/300)] md:gap-y-16 md:[--mm:calc(84cqw/300)] lg:[--mm:calc(76cqw/300)] xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center xl:gap-x-(--col-gap) xl:[--mm:calc(62cqw/300)]',
      )}
    >
      {/* a row's print, smaller than a row's so the machine stays the one large object: the
          heading and its paragraph, the strengths and the frameworks band, then the first action
          as its footer */}
      <div className="grid content-start gap-y-10 md:grid-cols-2 md:gap-x-(--col-gap) xl:grid-cols-1">
        <div className="grid content-start gap-y-7 md:col-span-2 xl:col-span-1">
          <Heading level={1} small title={copy.hero.title} />
          <p className={cn(text.prose, 'max-w-[26em]')}>{copy.hero.body}</p>
        </div>
        {/* each strength under its row's sign, a link down to the row, in two lines broken as a
            heading is, so the three fit side by side from 320 px */}
        <ul className="grid grid-cols-[repeat(3,auto)] content-start justify-between gap-x-3">
          {copy.hero.strengths.map((item) => {
            const Emblem = emblems[item.row];
            const at = headingBreak(item.text);
            return (
              <li key={item.row}>
                <a
                  href={`#${item.row}`}
                  className="group/strength grid justify-items-start gap-y-3"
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
                      'whitespace-nowrap group-hover/strength:underline group-hover/strength:underline-offset-4',
                    )}
                  >
                    {item.text.slice(0, at)}
                    <br />
                    {item.text.slice(at + 1)}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
        {/* the frameworks' emblem: Fumadocs set into the framework under it. From `xl`, the band's
            chevrons point at the machine the frameworks run. The count and the names start on the
            frame's top, trimmed to their cap height. */}
        <Band
          emblem={
            <>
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
            </>
          }
        >
          <p className="grid justify-items-start gap-1.5">
            <span className={cn(text.figure, '[text-box:trim-start_cap_alphabetic]')}>
              {frameworks.length}
            </span>
            <span className={cn(text.readout, 'text-ink-muted')}>frameworks</span>
          </p>
          <ul
            className={cn(
              text.readout,
              'space-y-0.5 text-ink-muted [text-box:trim-start_cap_alphabetic]',
            )}
          >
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
        </Band>
        <div className={cn(rule, 'flex flex-wrap gap-4 pt-4 md:col-span-2 xl:col-span-1')}>
          <Go href="/docs">Get started</Go>
          <Command command={command} tone="ink" />
        </div>
      </div>
      {/* The wordmark is set to the machine's width and lies behind its foot, the machine covering
          its upper half, as the object's ground, so assistive technology skips it. Geist's
          "Fumadocs" at 700 and -0.055em is 4.5468em of ink, starting 0.074em in; its line box, 1em,
          holds the baseline 0.856em down, where it ends. */}
      <div className="grid justify-self-center [--em:calc(var(--mm)*150/4.5468)] sm:[--em:calc(var(--mm)*300/4.5468)]">
        <Machine
          className="z-1"
          presets={await loadPresets()}
          pages={pages}
          version={ui.version.split('.', 2).join('.')}
        />
        <p
          aria-hidden
          className="-ms-[0.074em] -mt-[0.47em] -mb-[0.144em] text-(length:--em) leading-none font-bold tracking-[-0.055em] whitespace-nowrap text-orange select-none"
        >
          Fumadocs
        </p>
      </div>
    </section>
  );
}

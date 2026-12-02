import type { ReactNode } from 'react';
import Link from 'next/link';
import { asMarkdown } from 'fumadocs-core/server';
import { flattenTree } from 'fumadocs-core/page-tree';
import ui from 'fumadocs-ui/package.json';
import { cn } from '@/lib/cn';
import { createTree } from '@/components/layout-preview/demo';
import { block, shell, url } from '../../markdown';
import { command, copy, frameworks } from '../../content';
import { text } from '../../ui/story';
import { Command } from './command';
import { Machine } from './machine';
import { loadPresets } from './presets';

const RUNS_ON = 'Runs on';

export async function Hero() {
  if (asMarkdown()) {
    const names: string[] = [];
    for (const item of frameworks) names.push(`[${item.name}](${url(item.href)})`);
    return block`
      # Fumadocs

      ## ${copy.hero.title}

      ${copy.hero.body}

      ${RUNS_ON} ${names.join(', ')}.

      ${shell(command)}

      [Get started](${url('/docs')}).
    `;
  }

  const pages: string[] = [];
  for (const item of flattenTree(createTree('').children)) pages.push(item.url.slice(1));
  const names: ReactNode[] = [];
  for (const item of frameworks) {
    if (names.length > 0) names.push(', ');
    names.push(
      <Link
        key={item.href}
        href={item.href}
        prefetch={false}
        className="hover:underline hover:underline-offset-4"
      >
        {item.name}
      </Link>,
    );
  }

  // The wordmark's ink fills the grid between its margins: Geist's "Fumadocs" at 700 and
  // -0.055em is 4.5468em of ink, starting 0.074em in. Its line box is cut to its cap height, and
  // to 16% of its x-height (0.536em) over its baseline, where the machine covers it.
  return (
    <section
      id="hero"
      className="@container mx-auto grid w-full max-w-[calc(var(--max)+2*var(--gutter))] px-(--gutter) [--em:calc(100cqw/4.5468)]"
    >
      <h1 className="-ms-[0.074em] mt-[0.035em] -mb-[0.2308em] text-(length:--em) leading-none font-bold tracking-[-0.055em] whitespace-nowrap text-orange">
        Fumadocs
      </h1>
      {/* the machine's millimetre: a portrait machine 150 mm wide on a phone, the poster's 300 mm
          across the page, and beside the text from `lg` the banner's 48.5% of it */}
      <div className="relative grid gap-y-[clamp(48px,6vw,96px)] [--mm:calc(100cqw/150)] sm:[--mm:calc(100cqw/300)] lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-x-(--col-gap) lg:[--mm:calc(48.5cqw/300)]">
        <Machine
          presets={await loadPresets()}
          pages={pages}
          version={ui.version.split('.', 2).join('.')}
        />
        <div
          className={cn(
            text.prose,
            'grid content-end gap-y-12 lg:h-0 lg:min-h-full lg:grid-rows-[1fr_1fr_auto] lg:content-stretch lg:gap-y-4 lg:pt-[calc(var(--mm)*35)] xl:gap-y-8',
          )}
        >
          <Row heading={<h2 className={text.heading}>{copy.hero.title}</h2>}>
            <p className="max-w-[36em] text-pretty">{copy.hero.body}</p>
          </Row>
          <Row heading={<p className="font-semibold">{RUNS_ON}</p>}>
            <p>{names}</p>
          </Row>
          <Row
            footer
            heading={
              <Link
                href="/docs"
                prefetch={false}
                className="font-semibold hover:underline hover:underline-offset-4"
              >
                Get started
              </Link>
            }
          >
            <Command />
          </Row>
        </div>
      </div>
    </section>
  );
}

/** Trimmed to the cap height so both columns share a cap line, and the footer to its baseline. */
function Row({
  heading,
  footer,
  children,
}: {
  heading: ReactNode;
  footer?: boolean;
  children: ReactNode;
}) {
  const trim = footer
    ? '[text-box:trim-both_cap_alphabetic]'
    : '[text-box:trim-start_cap_alphabetic]';
  return (
    <div
      className={cn(
        'grid content-start md:max-lg:grid-cols-2 md:max-lg:gap-x-(--col-gap) xl:grid-cols-[0.75fr_1fr] xl:gap-x-8',
        footer && 'lg:max-xl:grid-cols-[auto_1fr] lg:max-xl:gap-x-8',
      )}
    >
      <div className={cn('border-t-(length:--rule) border-ink pt-5', trim)}>{heading}</div>
      <div
        className={cn(
          'border-t-(length:--rule) border-transparent pt-3 md:max-lg:border-ink md:max-lg:pt-5 xl:border-ink xl:pt-5',
          footer && 'lg:max-xl:border-ink lg:max-xl:pt-5',
          trim,
        )}
      >
        {children}
      </div>
    </div>
  );
}

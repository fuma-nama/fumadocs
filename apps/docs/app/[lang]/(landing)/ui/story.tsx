import type { ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { headingBreak } from '@/lib/heading';

/**
 * The poster's proportions: its 46 px headings and 26.5 px prose on a 2400 px sheet are about
 * 28 px and 17 px on a 1440 px page.
 */
export const text = {
  heading:
    'text-[clamp(1.5rem,1rem+0.833vw,2rem)] leading-[1.1] font-semibold tracking-[-0.022em] text-balance',
  headline: 'font-(family-name:--font-headline) leading-[1.04] font-semibold tracking-[-0.012em]',
  prose: 'text-[clamp(1rem,0.875rem+0.208vw,1.125rem)] leading-[1.42] text-pretty',
  readout:
    'font-mono text-[11px] leading-4 font-normal tracking-[0.01em] [font-variant-ligatures:none]',
};

export const frame = 'mx-auto w-full max-w-[calc(var(--max)+2*var(--gutter))] px-(--gutter)';

export interface Metric {
  value: number;
  label: string;
  href: string;
}

/** the heavy pen, as thick as the heading's stems */
export const heavy = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 3,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export const fine = { ...heavy, strokeWidth: 1.5 };

export function Pen({ d, viewBox, className }: { d: string; viewBox: string; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox={viewBox}
      preserveAspectRatio="none"
      className={cn('overflow-visible', className)}
    >
      <path d={d} {...heavy} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * The longest line, "one command away.", is 9.86em, so a measure of 10em sets every heading at one
 * size that fits its column.
 */
export function Heading({
  title,
  level = 2,
  className,
}: {
  title: string;
  level?: 1 | 2;
  className?: string;
}) {
  const at = headingBreak(title);
  const Tag = level === 1 ? 'h1' : 'h2';

  return (
    <Tag className={cn('@container max-w-[520px]', className)}>
      {/* joined, not merged: a merge drops the leading for the size, as `text-*` sets both */}
      <span
        className={`${text.headline} block text-[calc(100cqi/10)] text-balance [text-box:trim-both_cap_alphabetic]`}
      >
        <span className="block">{title.slice(0, at)}</span>{' '}
        <span className="block italic">{title.slice(at + 1)}</span>
      </span>
    </Tag>
  );
}

/**
 * The dashes are a border's image, so they snap to device pixels as the rules do; a background box
 * of 1.5 px paints 1 or 2 px by its position.
 */
export function Perforation({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'block h-0 w-full shrink-0 border-t-(length:--rule) border-solid opacity-45 [border-image:repeating-linear-gradient(to_right,currentColor_0_6px,transparent_6px_11px)_1]',
        className,
      )}
    />
  );
}

/**
 * A row: its print, its stage, and the band between them. `layout` places the same parts:
 *
 * - `end` and `start`: from `xl`, the band on the page's axis between the print and the stage.
 * - `panorama`: the wide stage under the print, the band as a strip under it.
 * - `portrait`: the tall stage on the start side, the band inside the print.
 */
export function Section({
  id,
  title,
  body,
  metrics,
  emblem,
  marks,
  closure,
  around,
  layout = 'end',
  level,
  children,
}: {
  id: string;
  title: string;
  body?: string;
  metrics: Metric[];
  /** drawn on a 104 unit square */
  emblem: ReactNode;
  marks: { under: string; sides: [string, string] };
  closure: ReactNode;
  /** a panorama's band content sharing the sign's cell from `xl` */
  around?: ReactNode;
  layout?: 'end' | 'start' | 'panorama' | 'portrait';
  level?: 1 | 2;
  children: ReactNode;
}) {
  const sign = { id, marks, emblem };
  const last = (
    <div
      className={cn(
        text.readout,
        'border-t-(length:--rule) border-ink pt-3 [text-box:trim-start_cap_alphabetic]',
        !body && 'md:max-xl:pt-8 xl:mt-auto',
      )}
    >
      {closure}
    </div>
  );

  if (layout === 'panorama')
    return (
      <section id={id} className={cn(frame, 'pt-(--section)')}>
        <div className="grid gap-x-(--col-gap) gap-y-8 border-t-(length:--rule) border-ink pt-8 md:grid-cols-2 md:items-start xl:pt-12">
          <Heading title={title} level={level} />
          {body && (
            <p className={cn(text.prose, 'max-w-[36em] md:[text-box:trim-start_cap_alphabetic]')}>
              {body}
            </p>
          )}
        </div>
        <div className="mt-12 xl:mt-14">{children}</div>
        <div className="mt-10 grid gap-y-6 max-md:justify-items-center xl:mt-12">
          <Perforation />
          {/* on a phone the sign's parts join the band's column, so the closure comes last */}
          <div className="grid items-center gap-y-10 max-md:contents xl:*:col-start-1 xl:*:row-start-1">
            <Sign
              {...sign}
              point="up"
              before={<Metrics metrics={metrics} />}
              after={<div className={text.readout}>{closure}</div>}
              className="max-md:contents"
            />
            {around}
          </div>
          <Perforation className="max-md:order-last" />
        </div>
      </section>
    );

  const copy = (
    <div
      className={cn(
        'grid gap-x-(--col-gap) gap-y-8 border-t-(length:--rule) border-ink pt-8 xl:gap-y-10 xl:pt-12',
        body && 'md:max-xl:grid-cols-2 md:max-xl:items-start',
      )}
    >
      <Heading title={title} level={level} />
      {body && (
        <p
          className={cn(
            text.prose,
            'max-w-[36em] md:max-xl:[text-box:trim-start_cap_alphabetic] 2xl:max-w-[27em]',
          )}
        >
          {body}
        </p>
      )}
    </div>
  );

  if (layout === 'portrait')
    return (
      <section id={id} className={cn(frame, 'pt-(--section)')}>
        {/* half a sign short of the page's axis, so the sign sits on the axis with other rows' */}
        <div className="grid gap-y-10 xl:grid-cols-[calc(50%-8rem)_minmax(0,1fr)] xl:gap-x-16">
          <div className="xl:order-last xl:flex xl:flex-col xl:gap-y-14">
            {copy}
            <div className="mt-10 grid gap-y-6 xl:mt-0">
              <Perforation />
              <Sign
                {...sign}
                point="start"
                after={<Metrics metrics={metrics} />}
                className="xl:grid-cols-[auto_auto_1fr]"
              />
              <Perforation />
            </div>
            <div className="mt-10 xl:mt-0">{last}</div>
          </div>
          <div className="mx-auto w-full max-w-[30rem] xl:max-w-none">{children}</div>
        </div>
      </section>
    );

  const start = layout === 'start';
  return (
    <section id={id} className={cn(frame, 'pt-(--section)')}>
      <div className="grid gap-y-10 xl:grid-cols-[minmax(0,1fr)_8.5rem_minmax(0,1fr)] xl:gap-x-6">
        <div
          className={cn(
            'flex flex-col gap-y-10 xl:gap-y-14 2xl:w-full 2xl:max-w-[37rem]',
            start ? 'xl:order-last xl:ps-10 2xl:justify-self-end' : 'xl:pe-10',
            !body && 'md:max-xl:grid md:max-xl:grid-cols-2 md:max-xl:gap-x-(--col-gap)',
          )}
        >
          {copy}
          {last}
        </div>
        <div className="flex flex-col items-center gap-y-4 md:grid md:grid-cols-[1fr_auto_1fr] md:gap-x-12 xl:flex xl:gap-0">
          <Perforation className="md:col-span-3" />
          <Metrics
            metrics={metrics}
            className="md:justify-self-end xl:mt-6 xl:flex-col xl:items-center xl:gap-y-5"
          />
          <Perforation className="hidden xl:mt-6 xl:block" />
          <Sign {...sign} point={layout} className="md:col-start-2 xl:my-auto" />
          <Perforation className="md:col-span-3" />
        </div>
        <div className={cn(start && 'xl:order-first')}>{children}</div>
      </div>
    </section>
  );
}

function Metrics({ metrics, className }: { metrics: Metric[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap justify-center gap-x-10 gap-y-5', className)}>
      {metrics.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          prefetch={false}
          className="group/pair grid justify-items-center gap-1.5"
        >
          <span className="text-[22px] leading-none font-semibold tracking-[-0.02em] tabular-nums">
            {item.value}
          </span>
          <span
            className={cn(
              text.readout,
              'whitespace-nowrap text-ink-muted group-hover/pair:underline group-hover/pair:underline-offset-4',
            )}
          >
            {item.label}
          </span>
        </Link>
      ))}
    </div>
  );
}

/**
 * `before` and `after` sit on the frame's centre line: the marks over and under the frame are one
 * line each, so the frame is the middle of its column.
 */
export function Sign({
  id,
  marks,
  emblem,
  point,
  before,
  after,
  className,
}: {
  id: string;
  marks: { under: string; sides: [string, string] };
  emblem: ReactNode;
  point: 'end' | 'start' | 'up';
  before?: ReactNode;
  after?: ReactNode;
  className?: string;
}) {
  const corners = 'M1 13V1H13M115 1H127V13M127 115V127H115M13 127H1V115';
  const chevrons = (
    <svg
      aria-hidden
      viewBox="0 0 30 12"
      className={cn(
        'h-3 w-[30px] opacity-45 md:col-start-2',
        point === 'up' && '-rotate-90',
        point === 'start' && '-scale-x-100',
        point !== 'up' && 'hidden xl:block',
      )}
    >
      <path d="M2 1.5L6.5 6L2 10.5M12 1.5L16.5 6L12 10.5M22 1.5L26.5 6L22 10.5" {...fine} />
    </svg>
  );

  return (
    <figure
      className={cn(
        'flex flex-col items-center gap-y-6 md:grid md:grid-cols-[1fr_auto_1fr] md:items-center md:justify-items-center md:gap-y-3',
        className,
      )}
    >
      {point === 'up' && chevrons}
      {before && <div className="md:col-start-1 md:justify-self-end md:pe-12">{before}</div>}
      <div className="grid justify-items-center gap-2 md:col-start-2">
        <a
          href={`#${id}`}
          className={cn(text.readout, 'text-ink-muted hover:underline hover:underline-offset-4')}
        >
          #{id}
        </a>
        <div className="relative grid size-32 place-items-center">
          <svg aria-hidden viewBox="0 0 128 128" className="absolute inset-0 size-full opacity-45">
            <path d={corners} fill="none" stroke="currentColor" strokeWidth={1.5} />
          </svg>
          {marks.sides.map((mark, i) => (
            <span
              key={mark}
              aria-hidden
              className={cn(
                text.readout,
                'absolute top-1/2 -translate-y-1/2 whitespace-nowrap opacity-45 [writing-mode:vertical-rl]',
                i === 0 ? '-left-1 rotate-180' : '-right-1',
              )}
            >
              {mark}
            </span>
          ))}
          <svg aria-hidden viewBox="0 0 104 104" className="size-24 overflow-visible">
            {emblem}
          </svg>
        </div>
        <span className={cn(text.readout, 'whitespace-nowrap text-ink-muted')}>{marks.under}</span>
      </div>
      {after && (
        <div className="max-md:order-last md:col-start-3 md:justify-self-start md:ps-12">
          {after}
        </div>
      )}
      {point !== 'up' && chevrons}
    </figure>
  );
}

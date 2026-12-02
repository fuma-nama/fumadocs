import type { ComponentProps, ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { headingBreak } from '@/lib/heading';

/**
 * The poster's proportions: its 46 px headings and 26.5 px prose on a 2400 px sheet are about
 * 28 px and 17 px on a 1440 px page.
 */
export const text = {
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
      <path d={d} {...fine} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * A control is a plate printed with the heavy pen: a solid fill whose corners take the pen's round
 * join, with its label cut out of it. Small as a readout, it stays a fine printed detail beside the
 * print it closes. The signal fills a footer's first action; other plates print in ink at the second
 * tone.
 */
export const plate = {
  root: 'group/plate relative isolate inline-flex shrink-0 cursor-pointer items-start rounded-[1.5px] font-normal tracking-normal select-none',
  /** a plate without a point takes the page's ring; a pointed one draws its own round its shape */
  ring: 'outline-orange focus-visible:outline-2 focus-visible:outline-offset-3',
  code: 'font-mono [font-variant-ligatures:none]',
};

/**
 * The sizes, each with its point at the chevrons' right angle. A footer's or the band's control is
 * set between the paragraph and the readouts, as the navbar's are, so it reads as a fine detail and
 * still as a button. A link inside a readout caption takes the readout's, drawn 20 px tall and
 * reaching 24 px for a finger.
 */
const sizes = {
  control: {
    root: 'text-[13px] leading-none',
    chevron: 'top-2',
    face: 'h-7 gap-2 px-2.5',
    end: 'pe-6',
    body: 'end-3.5',
    point: { box: 'w-3.5', viewBox: '0 0 14 28', d: 'M-2 1.5H0L12.5 14L0 26.5H-2Z' },
    ring: {
      body: 'end-[12.34px]',
      box: 'h-[38px] w-[24px]',
      viewBox: '0 -5 24 38',
      d: 'M-1 -4H1.66L19.66 14L1.66 32H-1',
    },
  },
  readout: {
    root: `${text.readout} after:absolute after:inset-x-0 after:-inset-y-0.5`,
    chevron: 'top-1',
    face: 'h-5 gap-1.5 px-1.5',
    end: 'pe-4',
    body: 'end-2.5',
    point: { box: 'w-2.5', viewBox: '0 0 10 20', d: 'M-2 1.5H0L8.5 10L0 18.5H-2Z' },
    ring: {
      body: 'end-[8.34px]',
      box: 'h-[30px] w-[20px]',
      viewBox: '0 -5 20 30',
      d: 'M-1 -4H1.66L15.66 10L1.66 24H-1',
    },
  },
};

export function plateRoot(size: keyof typeof sizes = 'control') {
  return cn(plate.root, sizes[size].root);
}

export interface PlateProps {
  tone?: 'signal' | 'ink';
  size?: keyof typeof sizes;
  /** a go plate is cut to a point toward where it leads */
  point?: boolean;
  className?: string;
  children: ReactNode;
}

export function Plate({
  tone = 'signal',
  size = 'control',
  point = false,
  className,
  children,
}: PlateProps) {
  const at = sizes[size];
  const fill =
    tone === 'signal'
      ? 'text-orange'
      : 'text-[color-mix(in_srgb,var(--ink)_12%,var(--paper))] group-hover/plate:text-[color-mix(in_srgb,var(--ink)_20%,var(--paper))]';
  return (
    <span
      className={cn(
        'relative z-0 flex items-center transition-transform duration-150 ease-out group-active/plate:brightness-90 group-active/plate:duration-75 motion-reduce:transition-none',
        'group-active/plate:translate-x-[calc(var(--light-x)*2px)] group-active/plate:translate-y-[calc(var(--light-y)*2px)]',
        at.face,
        point && at.end,
        tone === 'signal' ? 'text-on-orange' : 'text-ink',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-y-0 start-0 -z-1 rounded-[1.5px] bg-current',
          point ? cn(at.body, 'rounded-e-none') : 'end-0',
          fill,
        )}
      />
      {point && (
        <>
          <svg
            aria-hidden
            viewBox={at.point.viewBox}
            className={cn(
              'absolute inset-y-0 end-0 -z-1 h-full overflow-visible',
              at.point.box,
              fill,
            )}
          >
            <path d={at.point.d} {...heavy} fill="currentColor" />
          </svg>
          {/* the focus ring, 3 px off the plate's edge all round, the point's included */}
          <span
            aria-hidden
            className={cn(
              'absolute -inset-y-[5px] -start-[5px] rounded-s-[6.5px] border-2 border-e-0 border-orange opacity-0 group-focus-visible/plate:opacity-100',
              at.ring.body,
            )}
          />
          <svg
            aria-hidden
            viewBox={at.ring.viewBox}
            className={cn(
              'absolute -end-2.5 -top-[5px] overflow-visible text-orange opacity-0 group-focus-visible/plate:opacity-100',
              at.ring.box,
            )}
          >
            <path d={at.ring.d} {...fine} strokeWidth={2} />
          </svg>
        </>
      )}
      {children}
    </span>
  );
}

/** a plate that leads to a page; pointed at, it leads off along the band's chevron */
export function Go({
  tone,
  size = 'control',
  children,
  ...props
}: ComponentProps<typeof Link> & Pick<PlateProps, 'tone' | 'size'>) {
  return (
    <Link prefetch={false} {...props} className={cn(plateRoot(size), 'outline-none')}>
      <Plate tone={tone} size={size} point className="group-hover/plate:translate-x-1">
        {children}
      </Plate>
      <svg
        aria-hidden
        viewBox="0 0 7 12"
        className={cn(
          'absolute start-[calc(100%+8px)] h-3 w-[7px] overflow-visible opacity-0 transition-[opacity,translate] duration-150 ease-out group-hover/plate:translate-x-1 group-hover/plate:opacity-45 motion-reduce:transition-none',
          sizes[size].chevron,
        )}
      >
        <path d="M1 1.5L5.5 6L1 10.5" {...fine} />
      </svg>
    </Link>
  );
}

/**
 * The longest line, "one command away.", is 9.86em, so a measure of 10em sets every heading at one
 * size that fits its column. `small` steps it down where an object is the large voice.
 */
export function Heading({
  title,
  level = 2,
  small = false,
}: {
  title: string;
  level?: 1 | 2;
  small?: boolean;
}) {
  const at = headingBreak(title);
  const Tag = level === 1 ? 'h1' : 'h2';

  return (
    <Tag className={cn('@container', small ? 'max-w-[22rem] 2xl:max-w-[26rem]' : 'max-w-[520px]')}>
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
  legend,
  layout = 'end',
  children,
}: {
  id: string;
  title: string;
  body?: string;
  metrics: Metric[];
  /** drawn on a 104 unit square */
  emblem: ReactNode;
  marks: { under: string; sides: [string, string] };
  /** a panorama whose band holds its links, like the Features orbit, has none */
  closure?: ReactNode;
  /** a panorama's band content sharing the sign's cell from `xl` */
  around?: ReactNode;
  /** a key to the stage, printed under the paragraph */
  legend?: ReactNode;
  layout?: 'end' | 'start' | 'panorama' | 'portrait';
  children: ReactNode;
}) {
  const sign = { id, marks, emblem };
  const last = (
    <div
      className={cn(
        'flex flex-wrap gap-x-6 gap-y-3 border-t-(length:--rule) border-ink pt-4',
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
          <Heading title={title} />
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
              after={
                closure && (
                  <div className="flex flex-wrap justify-center gap-x-6 gap-y-3">{closure}</div>
                )
              }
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
      <Heading title={title} />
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
      {legend && <div className="md:max-xl:col-start-2 xl:-mt-4">{legend}</div>}
    </div>
  );

  if (layout === 'portrait')
    return (
      <section id={id} className={cn(frame, 'pt-(--section)')}>
        {/* half a sign short of the page's axis, so the sign sits on the axis with other rows' */}
        <div className="grid gap-y-10 xl:grid-cols-[calc(50%-8rem)_minmax(0,1fr)] xl:gap-x-16">
          <div className="xl:order-last xl:flex xl:flex-col xl:gap-y-14">
            {copy}
            <Band {...sign} metrics={metrics} className="mt-10 xl:mt-0" />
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

/** the band set inside a print, its sign pointing back at the stage */
export function Band({
  metrics,
  className,
  ...sign
}: Pick<ComponentProps<typeof Sign>, 'id' | 'marks' | 'emblem'> & {
  metrics: Metric[];
  className?: string;
}) {
  return (
    <div className={cn('grid gap-y-6', className)}>
      <Perforation />
      <Sign
        {...sign}
        point="start"
        after={<Metrics metrics={metrics} />}
        className="xl:grid-cols-[auto_auto_1fr]"
      />
      <Perforation />
    </div>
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

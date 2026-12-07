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
  /** the controls' size, for what supports the prose: a post's description, its sections, a label */
  small: 'text-[13px] leading-5',
  /** a count beside its readout label */
  figure: 'text-[22px] leading-none font-semibold tracking-[-0.02em] tabular-nums',
};

/** the rule over a print's parts */
export const rule = 'border-t-(length:--rule) border-ink-rule';

/** a print's actions */
export const footer = 'flex flex-wrap gap-x-6 gap-y-3';

/** a sheet of prints, from `xl` two columns either side of the band's, as a row's */
export const sheet = 'xl:grid-cols-[repeat(2,minmax(0,1fr))_8.5rem_repeat(2,minmax(0,1fr))]';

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
        'relative z-0 flex items-center group-active/plate:brightness-90',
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
  className,
  ...props
}: ComponentProps<typeof Link> & Pick<PlateProps, 'tone' | 'size'>) {
  return (
    <Link prefetch={false} {...props} className={cn(plateRoot(size), 'outline-none', className)}>
      <Plate tone={tone} size={size} point>
        {children}
      </Plate>
      <svg
        aria-hidden
        viewBox="0 0 7 12"
        className={cn(
          'absolute start-[calc(100%+8px)] h-3 w-[7px] overflow-visible opacity-0 transition-opacity duration-150 ease-out group-hover/plate:opacity-45 motion-reduce:transition-none',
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

/** the band's chevrons, pointing to the end */
export function Chevrons({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 30 12" className={cn('h-3 w-[30px] opacity-45', className)}>
      <path d="M2 1.5L6.5 6L2 10.5M12 1.5L16.5 6L12 10.5M22 1.5L26.5 6L22 10.5" {...fine} />
    </svg>
  );
}

/**
 * A row: its print, its stage, and the band between them. `layout` places the same parts:
 *
 * - `end` and `start`: from `xl`, the band on the page's axis between the print and the stage.
 * - `panorama`: the wide stage under the print, the band as a strip under it.
 *
 * Below `xl` the band is the compact one: its sign folds to the frame beside the counts.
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
  layout?: 'end' | 'start' | 'panorama';
  children: ReactNode;
}) {
  const sign = { id, marks, emblem };
  // the paragraph under its heading at every width, so the two read as one group
  const copy = (
    <div className={cn(rule, 'grid gap-y-8 pt-8 xl:gap-y-10 xl:pt-12')}>
      <Heading title={title} />
      {body && <p className={cn(text.prose, 'max-w-[36em] 2xl:max-w-[27em]')}>{body}</p>}
      {legend && <div className="xl:-mt-4">{legend}</div>}
    </div>
  );

  if (layout === 'panorama')
    return (
      <section id={id} className={cn(frame, 'pt-(--section)')}>
        {copy}
        <div className="mt-12 xl:mt-14">{children}</div>
        <div className="mt-10 grid gap-y-6 max-md:justify-items-center xl:mt-12">
          <Perforation />
          <div className="grid items-center gap-y-6 md:gap-y-10 xl:*:col-start-1 xl:*:row-start-1">
            <Sign
              {...sign}
              point="up"
              before={<Metrics metrics={metrics} className="justify-center text-center" />}
              after={
                closure && (
                  <div className="flex flex-wrap justify-center gap-x-6 gap-y-3">{closure}</div>
                )
              }
            />
            {around}
          </div>
          <Perforation />
        </div>
      </section>
    );

  const start = layout === 'start';
  // the print's column, where the band stands between the text and the action from `lg`, as in the
  // hero, its perforation closing the text; from `xl` the band takes its own column on the page's
  // axis, so a paragraph is closed from its action by the print's own perforation, its chevrons
  // pointing at the band. Under a legend or a heading alone, the action follows on space.
  const side = start ? 'lg:col-start-2' : 'lg:col-start-1';
  const print = cn(
    '2xl:w-full 2xl:max-w-[37rem]',
    side,
    start ? 'xl:col-start-3 xl:ps-10 2xl:justify-self-end' : 'xl:pe-10',
  );
  return (
    <section id={id} className={cn(frame, 'pt-(--section)')}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-10 lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr] lg:gap-x-12 xl:grid-cols-[minmax(0,1fr)_8.5rem_minmax(0,1fr)] xl:grid-rows-[auto_1fr] xl:gap-x-6">
        <div className={cn(print, 'lg:row-start-1')}>{copy}</div>
        <div
          className={cn(
            'grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-6 gap-y-5 lg:row-start-2 lg:self-start xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:flex xl:flex-col xl:gap-0 xl:self-stretch',
            side,
          )}
        >
          <Perforation className="col-span-2" />
          <Metrics
            metrics={metrics}
            className="col-start-2 row-start-2 xl:mt-6 xl:flex-col xl:items-center xl:justify-center xl:gap-y-5 xl:text-center"
          />
          <Perforation className="hidden xl:mt-6 xl:block" />
          <Sign {...sign} point={layout} className="col-start-1 row-start-2 xl:my-auto" />
          <Perforation className="hidden xl:block" />
        </div>
        <div className={cn(print, 'grid content-start gap-y-5 lg:row-start-3 xl:row-start-2')}>
          {body && !legend && (
            <div className={cn('hidden items-center gap-x-3 xl:flex', start && 'flex-row-reverse')}>
              <Perforation className="w-auto flex-1" />
              <Chevrons className={cn('shrink-0', start && '-scale-x-100')} />
            </div>
          )}
          <div className={footer}>{closure}</div>
        </div>
        <div
          className={cn(
            'lg:row-span-3 lg:row-start-1 xl:row-span-2',
            start ? 'lg:col-start-1' : 'lg:col-start-2 xl:col-start-3',
          )}
        >
          {children}
        </div>
      </div>
    </section>
  );
}

/** the frame an emblem is set in, drawn by its corners */
const corners = (
  <svg aria-hidden viewBox="0 0 128 128" className="absolute inset-0 size-full opacity-45">
    <path
      d="M1 13V1H13M115 1H127V13M127 115V127H115M13 127H1V115"
      {...fine}
      strokeLinecap="butt"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

/**
 * The banner's band set in a print: its chevrons point at the stage, then the emblem in its frame,
 * and what the band counts.
 */
export function Band({
  emblem,
  children,
  className,
}: {
  /** drawn on a 104 unit square */
  emblem: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('grid content-start gap-y-5', className)}>
      <div className="flex items-center gap-x-3">
        <Perforation className="w-auto flex-1" />
        <Chevrons className="hidden shrink-0 xl:block" />
      </div>
      <div className="flex items-start gap-x-6">
        <div className="relative grid size-16 shrink-0 place-items-center">
          {corners}
          <svg aria-hidden viewBox="0 0 104 104" className="size-11 overflow-visible">
            {emblem}
          </svg>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Metrics({ metrics, className }: { metrics: Metric[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap gap-x-10 gap-y-5', className)}>
      {metrics.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          prefetch={false}
          className="group/pair grid gap-1.5"
        >
          <span className={text.figure}>{item.value}</span>
          <span
            className={cn(
              text.readout,
              'text-ink-muted group-hover/pair:underline group-hover/pair:underline-offset-4',
            )}
          >
            {item.label}
          </span>
        </Link>
      ))}
    </div>
  );
}

interface SignProps {
  id: string;
  marks: { under: string; sides: [string, string] };
  /** drawn on a 104 unit square */
  emblem: ReactNode;
  /** where its chevrons point */
  point: 'end' | 'start' | 'up';
  before?: ReactNode;
  after?: ReactNode;
  className?: string;
}

/**
 * `before` and `after` sit on the frame's centre line: the marks over and under the frame are one
 * line each, so the frame is the middle of its column. Below `xl` it folds to the compact band's
 * frame, without its marks and chevrons.
 */
export function Sign({ id, marks, emblem, point, before, after, className }: SignProps) {
  const chevrons = (
    <Chevrons
      className={cn(
        'col-start-2 hidden xl:block',
        point === 'up' && '-rotate-90',
        point === 'start' && '-scale-x-100',
      )}
    />
  );

  return (
    <figure
      className={cn(
        'grid grid-cols-[1fr_auto_1fr] items-center justify-items-center gap-y-3',
        className,
      )}
    >
      {point === 'up' && chevrons}
      {before && <div className="col-start-1 justify-self-end pe-6 xl:pe-12">{before}</div>}
      <div className="col-start-2 grid justify-items-center gap-2">
        <a
          href={`#${id}`}
          className={cn(
            text.readout,
            'text-ink-muted hover:underline hover:underline-offset-4 max-xl:hidden',
          )}
        >
          #{id}
        </a>
        <div className="relative grid size-16 place-items-center xl:size-32">
          {corners}
          {marks.sides.map((mark, i) => (
            <span
              key={mark}
              aria-hidden
              className={cn(
                text.readout,
                'absolute top-1/2 -translate-y-1/2 whitespace-nowrap opacity-45 [writing-mode:vertical-rl] max-xl:hidden',
                i === 0 ? '-left-1 rotate-180' : '-right-1',
              )}
            >
              {mark}
            </span>
          ))}
          <svg aria-hidden viewBox="0 0 104 104" className="size-11 overflow-visible xl:size-24">
            {emblem}
          </svg>
        </div>
        <span className={cn(text.readout, 'whitespace-nowrap text-ink-muted max-xl:hidden')}>
          {marks.under}
        </span>
      </div>
      {after && <div className="col-start-3 justify-self-start ps-6 xl:ps-12">{after}</div>}
      {point !== 'up' && chevrons}
    </figure>
  );
}

/** a perforation running down the spine, set either side of it */
const rail =
  'absolute inset-y-0 w-0 border-l-(length:--rule) opacity-45 [border-image:repeating-linear-gradient(to_bottom,currentColor_0_6px,transparent_6px_11px)_1]';

/**
 * The band running down a sheet's axis beside its prints, from `xl`: the sign held under the navbar
 * between two perforations. Below, the head's band stands over the sheet.
 */
export function Spine({
  rows,
  className,
  ...sign
}: Omit<SignProps, 'point' | 'before' | 'after'> & {
  /** the sheet's row tracks it spans */
  rows: number;
}) {
  return (
    <li
      className={cn('relative col-start-3 hidden xl:block', className)}
      style={{ gridRow: `1 / span ${rows}` }}
    >
      <span aria-hidden className={cn(rail, '-left-3')} />
      <span aria-hidden className={cn(rail, '-right-3')} />
      <div className="sticky top-24 grid justify-items-center py-2">
        <Sign {...sign} point="up" />
      </div>
    </li>
  );
}

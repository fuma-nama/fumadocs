'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { TOCItem, type TOCItemType, useActiveAnchor } from 'fumadocs-core/toc';
import { cn } from '@/lib/cn';
import { fine, heavy, Perforation, plate, Plate, plateRoot, text } from '../ui/story';

/** px from one section's station to the next, room for a label of two lines */
const pitch = 52;
/** a station's height in its row: the middle of its label's first line */
const line = 10;
/** the landing's curve: quick off the mark, long to settle */
const ease = 'ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none';
const round = (n: number) => Math.round(n * 100) / 100;
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A post's sections as stations on an orbit round the post, as the banner's moon carries its
 * stations: each section a station, each of its subsections a tick after it. The moon travels the
 * orbit to the section being read, the heavy pen drawing the orbit behind it.
 *
 * From `xl` the orbit stands in its own column. Below, a bar sticks under the navbar with the
 * section being read, its edge the post's scale drawn by the heavy pen as far as the reader has
 * come, and its plate prints the orbit out from under its edge.
 */
export function Contents({
  toc,
}: {
  /** with at least one section */
  toc: TOCItemType[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const id = useId();
  const anchor = useActiveAnchor();

  const sections: { item: TOCItemType; subsections: number }[] = [];
  let index = -1;
  for (const item of toc) {
    if (item.depth === 2) {
      if (item.url === `#${anchor}`) index = sections.length;
      sections.push({ item, subsections: 0 });
    } else if (item.depth > 2 && sections.length > 0) sections[sections.length - 1].subsections++;
  }

  // the circle's centre level with the middle station, wide enough that the arc stays a curve;
  // the middle station's tick ends on the column's edge, where the text above starts
  const r = Math.max(180, sections.length * pitch * 0.8);
  const middle = ((sections.length - 1) * pitch) / 2;
  const cx = 14 + r;
  const x = (y: number) => round(cx - Math.sqrt(r * r - (y - middle) ** 2));
  const arc = (from: number, to: number) =>
    `M${x(from)} ${from + line}A${r} ${r} 0 0 0 ${x(to)} ${to + line}`;
  const last = (sections.length - 1) * pitch;
  const start = -pitch / 2;
  const end = last + pitch / 2;
  const angle = (y: number) => Math.asin((y - middle) / r);
  const moon = index < 0 ? start : index * pitch;

  // the orbit's ticks, out from it: a long one at each station, a short one at each subsection
  let ticks = '';
  // the bar's scale: a station at each section's start and at the post's end, a tick at each
  // subsection
  let stations = 'M100 0v7';
  let marks = '';
  const count = sections.length;
  for (let i = 0; i < count; i++) {
    stations += `M${(i / count) * 100} 0v7`;
    const { subsections } = sections[i];
    for (let j = 1; j <= subsections; j++)
      marks += `M${((i + j / (subsections + 1)) / count) * 100} 3v4`;
    for (let j = 0; j <= subsections; j++) {
      const y = i * pitch + (j * (i === count - 1 ? pitch / 2 : pitch)) / (subsections + 1);
      const [from, to] = j === 0 ? [8, 14] : [5, 9];
      const ux = (x(y) - cx) / r;
      const uy = (y - middle) / r;
      ticks += `M${round(x(y) + ux * from)} ${round(y + line + uy * from)}L${round(x(y) + ux * to)} ${round(y + line + uy * to)}`;
    }
  }

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <nav
      ref={ref}
      aria-label="On this page"
      className="relative z-30 col-start-1 row-start-2 max-xl:sticky max-xl:top-14 max-xl:self-start xl:col-start-3"
    >
      {/* the page's paper under the navbar edge to edge, on the navbar's hairline, its content on
          the post's column */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          const list = scroller.current;
          const current = list?.querySelector('[aria-current]');
          // a long post's sheet opens on the section being read
          if (!open && list && current)
            list.scrollTop +=
              current.getBoundingClientRect().top -
              list.getBoundingClientRect().top -
              list.clientHeight / 2;
          setOpen(!open);
        }}
        className={cn(
          plate.ring,
          text.small,
          'group/plate ms-[calc(50%-50vw)] block w-screen border-b border-fd-border bg-paper px-[calc(50vw-50%)] text-start focus-visible:-outline-offset-2 xl:hidden',
        )}
      >
        <span className="relative flex h-12 items-center gap-3">
          {/* keyed, so each new section slides in as the reader reaches it */}
          <span
            key={index}
            className={cn(
              'min-w-0 flex-1 truncate transition-[opacity,translate] duration-300 starting:translate-y-2 starting:opacity-0',
              ease,
            )}
          >
            {sections[index]?.item.title ?? 'On this page'}
          </span>
          <span className={plateRoot('readout')}>
            <Plate tone="ink" size="readout" className="tabular-nums">
              {pad(index + 1)}/{pad(sections.length)}
              <svg
                aria-hidden
                viewBox="0 0 10 10"
                className={cn(
                  'size-2.5 transition-transform duration-300',
                  open && 'rotate-180',
                  ease,
                )}
              >
                <path d="M2 3.5L5 6.5L8 3.5" {...fine} />
              </svg>
            </Plate>
          </span>
          <svg
            aria-hidden
            viewBox="0 0 100 7"
            preserveAspectRatio="none"
            className="absolute inset-x-0 -bottom-px h-[7px] w-full overflow-visible"
          >
            <path d={stations} {...fine} vectorEffect="non-scaling-stroke" />
            <path d={marks} {...fine} vectorEffect="non-scaling-stroke" className="opacity-45" />
          </svg>
          <span
            aria-hidden
            style={{ scale: `${(index + 1) / count} 1` }}
            className={cn(
              'absolute start-0 -bottom-[2px] h-[3px] w-full origin-left bg-ink transition-[scale] duration-500',
              ease,
            )}
          />
        </span>
      </button>
      {/* below `xl`, a sheet torn along a perforation */}
      <div className="max-xl:pointer-events-none max-xl:absolute max-xl:inset-x-0 max-xl:top-full max-xl:overflow-clip xl:sticky xl:top-24">
        {/* shut, the orbit inside stays still: its moon and pen move on the main thread */}
        <div
          id={id}
          className={cn(
            'transition-[translate,visibility] max-xl:pointer-events-auto max-xl:bg-paper motion-reduce:transition-none',
            open
              ? cn('duration-300', ease)
              : 'duration-200 ease-[cubic-bezier(0.4,0,1,1)] max-xl:invisible max-xl:-translate-y-full max-xl:[&_*]:transition-none',
          )}
        >
          {/* room above the first station and below the last for the orbit running past them */}
          <div
            ref={scroller}
            className="max-xl:max-h-[60svh] max-xl:overflow-y-auto max-xl:pt-8 max-xl:pb-10"
          >
            <ol className="relative grid">
              <svg
                aria-hidden
                className="pointer-events-none absolute top-0 left-0 size-px overflow-visible"
              >
                {/* solid between the stations, dotted where it runs on past the first and last */}
                <path d={arc(0, last)} {...fine} className="opacity-45" />
                <path
                  d={arc(start, 0) + arc(last, end)}
                  {...fine}
                  strokeDasharray="2 4"
                  className="opacity-45"
                />
                <path d={ticks} {...fine} className="opacity-45" />
                <path
                  d={arc(start, end)}
                  {...heavy}
                  strokeLinecap="butt"
                  pathLength={1}
                  strokeDasharray="1 1"
                  strokeDashoffset={round(
                    1 - (angle(moon) - angle(start)) / (angle(end) - angle(start)),
                  )}
                  className={cn('transition-[stroke-dashoffset] duration-500', ease)}
                />
                {sections.map((section, i) => (
                  <circle
                    key={section.item.url}
                    cx={x(i * pitch)}
                    cy={i * pitch + line}
                    r={4.5}
                    {...fine}
                    fill={i < index ? 'currentColor' : 'var(--paper)'}
                  />
                ))}
                {/* drawn at the leftmost point and turned round the orbit's centre, so it keeps
                      to the orbit */}
                <g
                  style={{
                    rotate: `${(-angle(moon)).toFixed(4)}rad`,
                    transformOrigin: `${cx}px ${middle + line}px`,
                  }}
                  className={cn('transition-[rotate] duration-500 [transform-box:view-box]', ease)}
                >
                  <circle cx={14} cy={middle + line} r={7} {...fine} fill="var(--paper)" />
                  <circle cx={14} cy={middle + line} r={4} fill="var(--orange)" />
                </g>
              </svg>
              {sections.map(({ item }, i) => (
                <li key={item.url} className="h-13 last:h-auto">
                  <TOCItem
                    href={item.url}
                    onClick={() => setOpen(false)}
                    aria-current={i === index ? 'location' : undefined}
                    style={{ paddingInlineStart: x(i * pitch) + 20 }}
                    className={cn(
                      plate.ring,
                      text.small,
                      'block w-fit pe-1 hover:underline hover:underline-offset-4',
                      i === index ? 'text-ink' : 'text-ink-muted',
                    )}
                  >
                    <span className="line-clamp-2">{item.title}</span>
                  </TOCItem>
                </li>
              ))}
            </ol>
          </div>
          <Perforation className="xl:hidden" />
        </div>
      </div>
    </nav>
  );
}

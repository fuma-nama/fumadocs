import { type ComponentProps, type CSSProperties, memo, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import m from './material.module.css';

// lengths are Tailwind spacing, which a figure sets to 0.1 mm: `--spacing: calc(var(--mm) / 10)`

export const mod = (n: number, by: number) => ((n % by) + by) % by;

/** only the marks of a part you turn rotate, so its shading stays still under the light */
export const turning =
  'transition-[rotate] duration-150 ease-out will-change-[rotate] motion-reduce:transition-none';

export function Key({
  label,
  icon: Icon,
  variant,
  wide,
  className,
  ...props
}: ComponentProps<'button'> & {
  label: string;
  icon?: LucideIcon;
  variant?: 'dome' | 'orange';
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        m.key,
        variant && m[variant],
        wide && m.pill,
        'absolute -translate-1/2 cursor-pointer outline-offset-2 outline-orange focus-visible:outline-2 disabled:cursor-default',
        'after:absolute after:-inset-13',
        wide ? 'h-88 w-198' : 'size-88',
        className,
      )}
      {...props}
    >
      <span className={m.cap}>
        {Icon && (
          <Icon
            aria-hidden
            strokeWidth={1.6}
            className={cn('size-40', props.disabled && 'opacity-35')}
          />
        )}
      </span>
    </button>
  );
}

/** a copy under them, moved toward the light's fall, is the light their far lips catch */
export function Holes({
  viewBox,
  className,
  style,
  children,
}: {
  viewBox: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <>
      <svg aria-hidden viewBox={viewBox} className={cn(m.lip, className)} style={style}>
        {children}
      </svg>
      <svg aria-hidden viewBox={viewBox} className={cn(m.hole, className)} style={style}>
        {children}
      </svg>
    </>
  );
}

const GRILLE: ReactNode[] = [];
for (let j = -2; j <= 2; j++) {
  for (let i = -7; i <= 7; i++) {
    const x = i * 1.7;
    const y = j * 1.7;
    // a field the size of the readout, its ends rounded
    if (Math.abs(x) > 8.8 && (Math.abs(x) - 8.8) ** 2 + y * y > 3.7 ** 2) continue;
    GRILLE.push(<circle key={`${i},${j}`} cx={x} cy={y} r={0.44} />);
  }
}

/** the readout's grille, and the microphone's hole past its end */
export function Grille({ className }: { className: string }) {
  return (
    <Holes viewBox="-13 -4.2 31 8.4" className={className}>
      {GRILLE}
      <circle cx={17} r={0.36} />
    </Holes>
  );
}

export function Led({
  on,
  r,
  className,
  style,
}: {
  on: boolean;
  r: number;
  className: string;
  style?: CSSProperties;
}) {
  return (
    <span
      aria-hidden
      data-on={on || undefined}
      className={cn(m.led, 'size-30 -translate-1/2', className)}
      style={style}
    >
      <Holes viewBox="-1.5 -1.5 3 3" className="absolute inset-0 size-full">
        <circle r={r + 0.12} />
      </Holes>
      <svg viewBox="-1.5 -1.5 3 3" className="absolute inset-0 size-full">
        <circle r={r} className={m.lens} />
        <circle r={r} className={m.light} />
        <circle cx={-r * 0.3} cy={-r * 0.35} r={r * 0.35} className={m.glint} />
      </svg>
    </span>
  );
}

/** the same whatever the angle, so turning doesn't draw them again */
const Dots = memo(function Dots({
  count,
  sweep,
  radius,
}: {
  count: number;
  sweep: number;
  radius: number;
}) {
  const dots: ReactNode[] = [];
  // engines differ in the last bits of sin and cos: rounded, the server's markup is the client's
  const round = (v: number) => Math.round(v * 1000) / 1000;
  for (let i = 0; i < count; i++) {
    const a = ((-sweep / 2 + (i * sweep) / (count - 1)) * Math.PI) / 180;
    dots.push(
      <circle
        key={i}
        cx={round(radius * Math.sin(a))}
        cy={round(-radius * Math.cos(a))}
        r={0.27}
      />,
    );
  }
  return dots;
});

/**
 * The ring stays out of the turning layer, which the compositor resamples wherever it lands between
 * pixels, so the hairline stays sharp.
 */
export function Scale({
  count,
  sweep,
  radius,
  angle,
}: {
  count: number;
  sweep: number;
  radius: number;
  angle: number;
}) {
  // half a millimetre of room past the ring: Gecko flattens a stroke that touches the edge
  const edge = radius + 2.2;
  const box = `${-edge} ${-edge} ${edge * 2} ${edge * 2}`;
  const fill = 'absolute -inset-6 size-[calc(100%+var(--spacing)*12)]';
  return (
    <>
      <Holes viewBox={box} className={fill}>
        <circle r={radius + 1.6} fill="none" strokeWidth={0.24} />
      </Holes>
      <Holes viewBox={box} className={cn(fill, turning)} style={{ rotate: `${angle}deg` }}>
        <Dots count={count} sweep={sweep} radius={radius} />
      </Holes>
    </>
  );
}

export function Monitor({ lit = false, children }: { lit?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        m.body,
        'grid gap-y-[calc(var(--mm)*4)] rounded-[calc(var(--mm)*6)] px-[calc(var(--mm)*7)] pt-[calc(var(--mm)*7)] pb-[calc(var(--mm)*4)] [--mm:1.5px]',
      )}
      style={{ '--h': 6 } as CSSProperties}
    >
      <div className={cn(m.glass, 'rounded-[calc(var(--mm)*3)] px-3.5 py-3')}>
        <pre className="font-mono text-[12px]/[18px] wrap-break-word whitespace-pre-wrap text-white/75 [font-variant-ligatures:none]">
          {children}
        </pre>
      </div>
      <span
        aria-hidden
        className={cn('size-[calc(var(--mm)*3)] rounded-full', lit ? 'bg-orange' : 'bg-white/25')}
      />
    </div>
  );
}

import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import m from './material.module.css';
import { type Frame, frames, sets } from './sets';
import s from './stage.module.css';

export function Stage({
  set,
  className,
  overlay,
  children,
}: {
  set: keyof typeof sets;
  className?: string;
  /** flat on the picture, square to the frame, laid out in its px */
  overlay?: ReactNode;
  children: ReactNode;
}) {
  // both frames' numbers; the card's container query picks one
  const style: Record<string, string> = {};
  for (const frame of ['wide', 'tall'] as const)
    for (const [key, value] of Object.entries({ ...frames[frame], ...sets[set][frame] }))
      style[`--${frame}-${key}`] = String(value);

  return (
    <div className={cn(s.frame, className)}>
      <div data-stage={set} className={cn(s.card, s[set])} style={style as CSSProperties}>
        <div className={s.camera}>
          <div className={s.world}>{children}</div>
          {overlay}
        </div>
      </div>
    </div>
  );
}

/** px from the camera's aim to the middle of the bottom edge (`z` toward the camera), and degrees */
export interface Pose {
  x: number;
  z: number;
  lift?: number;
  turn?: number;
  lean?: number;
  roll?: number;
  w: number;
  h: number;
}

function shade({ x, z, lift = 0, turn = 0, lean = 0, w, h }: Pose, depth: number) {
  const rad = (lean * Math.PI) / 180;
  const reach = h * Math.sin(rad);
  const middle = lift + (h / 2) * Math.cos(rad);
  return {
    x: x + middle * 0.18,
    z: z - reach / 2 - depth / 2 - middle * 0.22,
    turn,
    w: w * 0.96,
    d: Math.max(depth, reach + depth),
    blur: Math.round(4 + middle * 0.1 + lift * 0.12),
    alpha: +(0.55 * (140 / (140 + middle + lift))).toFixed(3),
  };
}

/**
 * Numbers of either frame as `--w<key>` and `--t<key>`, which the card's container query picks
 * between. Rounded: engines differ in the last digits, and a style must hydrate as the server wrote it.
 */
export function framed(values: Partial<Record<Frame, Record<string, number | string>>>) {
  const style: Record<string, string> = {};
  for (const frame of ['wide', 'tall'] as const)
    for (const [key, value] of Object.entries(values[frame] ?? {}))
      style[`--${frame[0]}${key}`] = typeof value === 'number' ? String(+value.toFixed(2)) : value;
  return style;
}

function place({ lift = 0, turn = 0, lean = 0, roll = 0, ...rest }: Pose) {
  return { ...rest, lift, turn, lean, roll };
}

/** without a `tall` pose, a body is hidden in the phone's frame */
export function Body({
  wide,
  tall,
  depth = 24,
  radius = 16,
  shadow: casts = true,
  baked = false,
  className,
  out,
  children,
}: {
  wide: Pose;
  tall?: Pose;
  depth?: number;
  radius?: number;
  /** false when its group casts one shadow for it */
  shadow?: boolean;
  /**
   * its walls and shadow are drawn in the set's image, for a body that never moves; hidden here,
   * they stay for `scripts/landing-sets` to capture
   */
  baked?: boolean;
  className?: string;
  out?: ReactNode;
  children?: ReactNode;
}) {
  const style = {
    '--depth': String(depth),
    '--radius': `${radius}px`,
    ...framed({ wide: place(wide), tall: tall && place(tall) }),
  };

  const layers: ReactNode[] = [];
  for (let i = depth / 2; i >= 1; i--)
    layers.push(
      <div
        key={i}
        hidden={baked}
        data-shell={baked || undefined}
        className={s.layer}
        style={{ '--i': String(i) } as CSSProperties}
      />,
    );

  return (
    <>
      {casts && (
        <div
          aria-hidden
          hidden={baked}
          data-shell={baked || undefined}
          className={cn(s.shadow, !tall && s.wideOnly)}
          style={
            framed({ wide: shade(wide, depth), tall: tall && shade(tall, depth) }) as CSSProperties
          }
        />
      )}
      <div className={cn(s.body, !tall && s.wideOnly)} style={style as CSSProperties}>
        {layers}
        <div className={cn(m.body, s.face, className)}>{children}</div>
        {out && <div className={s.out}>{out}</div>}
      </div>
    </>
  );
}

export const move = { render: s.render, arrive: s.arrive, scan: s.scan };

/** a part whose `background-image` loads with its set's image */
export const near = s.near;

/** a ref callback for a part of the scene */
export function arm(part: Element | null) {
  const card = part?.closest('[data-stage]');
  if (!(card instanceof HTMLElement)) return;
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      card.setAttribute('data-near', '');
    },
    { rootMargin: '100% 0px' },
  );
  near.observe(card);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => near.disconnect();

  card.setAttribute('data-armed', '');
  const seen = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      card.setAttribute('data-seen', '');
    },
    { threshold: 0.5 },
  );
  seen.observe(card);
  return () => {
    near.disconnect();
    seen.disconnect();
  };
}

export function replay(control: Element) {
  const card = control.closest('[data-stage]');
  if (!(card instanceof HTMLElement)) return;
  // finished moves are gone from `getAnimations()`: drop them and arm the scene again
  card.removeAttribute('data-armed');
  void card.offsetWidth;
  card.setAttribute('data-armed', '');
  card.setAttribute('data-seen', '');
}

/**
 * A ref callback for the box of a screen's frame. Chromium doesn't throttle an off-screen
 * same-origin frame, and while one is drawn, every scroll of the landing relayers the whole page;
 * the box hides it while it is more than a viewport away. Checked on scroll, before the page
 * paints, and hidden rather than skipped: an observer or `content-visibility` decides after the
 * paint, and a skipped frame paints a frame late, so a jump to the screen would show it empty.
 */
export function onlyNear(box: HTMLElement | null) {
  if (!box) return;
  const check = () => {
    const { top, bottom } = box.getBoundingClientRect();
    box.style.visibility = bottom > -innerHeight && top < 2 * innerHeight ? '' : 'hidden';
  };
  check();
  addEventListener('scroll', check, { passive: true });
  addEventListener('resize', check);
  return () => {
    removeEventListener('scroll', check);
    removeEventListener('resize', check);
  };
}

/** the mark of a scene's main control; it also arms the scene's moves */
export function Hint({
  used,
  wait,
  className,
  style,
}: {
  used: boolean;
  /** ms it waits for the scene's move before it draws, 1000 by default */
  wait?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      ref={arm}
      aria-hidden
      data-hint
      data-used={used || undefined}
      className={cn(s.hint, className)}
      style={wait === undefined ? style : ({ ...style, '--wait': `${wait}ms` } as CSSProperties)}
    />
  );
}

/** a pane of glass `rise` px off its body's face, behind it when negative */
export function Pane({
  rise,
  at = 0,
  className,
  children,
}: {
  rise: number;
  /** when it rises, in steps after the scene's first move */
  at?: number;
  className?: string;
  children: ReactNode;
}) {
  const style = { '--rise': `${rise}px`, '--at': String(at) } as CSSProperties;
  return (
    <>
      {rise > 0 && <div aria-hidden className={cn(s.paneShadow, className)} style={style} />}
      <div className={cn(s.pane, className)} style={style}>
        <div aria-hidden className={s.paneBack} />
        <div
          className={cn(
            palette,
            'relative grid size-full overflow-hidden rounded-[10px] border bg-fd-card text-fd-foreground',
          )}
        >
          {children}
        </div>
      </div>
    </>
  );
}

/**
 * The UI's primary is the signal, in its small-text tone, so a scene's orange lies on the feature
 * and not on the device; info stays the ink. Generate's frame restates it in `frame.module.css`,
 * on its page's body, where a selector must outrank `landing.css`'s tokens.
 */
export const palette = cn(
  '[--color-fd-card:var(--cap)] [--color-fd-popover:var(--cap)] [--color-fd-background:var(--cap)]',
  '[--color-fd-secondary:color-mix(in_oklab,var(--ink)_4%,var(--cap))] [--color-fd-muted:color-mix(in_oklab,var(--ink)_5%,var(--cap))]',
  '[--color-fd-border:color-mix(in_oklab,var(--ink)_12%,transparent)]',
  '[--color-fd-primary:var(--orange-ink)] [--color-fd-primary-foreground:var(--cap)] [--color-fd-info:var(--ink)]',
);

/** inert unless `live`: the device's keys are its controls, so nothing on a display takes focus */
export function Screen({
  live = false,
  className,
  children,
}: {
  live?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn(m.glass, 'absolute rounded-[7px] p-[6px]', className)}>
      <div
        inert={!live}
        className={cn(
          palette,
          'relative grid size-full overflow-hidden rounded-[3px] bg-fd-card text-fd-foreground',
        )}
      >
        {children}
      </div>
    </div>
  );
}

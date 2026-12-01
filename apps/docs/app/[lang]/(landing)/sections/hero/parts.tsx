'use client';
import {
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useRef,
  useSyncExternalStore,
} from 'react';
import { cn } from '@/lib/cn';
import { Led, mod, turning } from '../../ui/material';
import m from '../../ui/material.module.css';
import { type Screen, tabs } from './screen';

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));

function arrow(e: KeyboardEvent): number | undefined {
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') return 1;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') return -1;
  if (e.key === 'Home') return -Infinity;
  if (e.key === 'End') return Infinity;
}

interface Drag {
  x: number;
  y: number;
  from: number;
  last: number;
  turned: number;
}

interface TurnProps {
  label: string;
  value: number;
  count: number;
  /** turns round without an end: its value counts every detent */
  round?: boolean;
  text: string;
  /** the index's angle at a value, clockwise from the top */
  angle: (value: number) => number;
  onChange: (value: number) => void;
  onEngage: (active: boolean) => void;
  className?: string;
  children: (angle: number) => ReactNode;
}

export function Turn({
  label,
  value,
  count,
  round,
  text,
  angle,
  onChange,
  onEngage,
  className,
  children,
}: TurnProps) {
  const drag = useRef<Drag | null>(null);
  const step = angle(1) - angle(0);

  function set(next: number) {
    if (!round) next = clamp(next, count - 1);
    if (next !== value) onChange(next);
  }

  function degrees(e: PointerEvent, { x, y }: Pick<Drag, 'x' | 'y'>) {
    return (Math.atan2(e.clientY - y, e.clientX - x) * 180) / Math.PI;
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    drag.current = { ...center, from: value, last: degrees(e, center), turned: 0 };
    onEngage(true);
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const now = degrees(e, d);
    d.turned += mod(now - d.last + 180, 360) - 180;
    d.last = now;
    set(d.from + Math.round(d.turned / step));
  }

  function onPointerUp() {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    onEngage(false);
    if (Math.abs(d.turned) < step / 3) onChange(round ? value + 1 : (value + 1) % count);
  }

  function onKeyDown(e: KeyboardEvent) {
    const by = arrow(e);
    if (by === undefined) return;
    e.preventDefault();
    // round, it has no ends: Home and End go to the first and last detent of this turn
    if (round && !Number.isFinite(by)) set(value - mod(value, count) + (by > 0 ? count - 1 : 0));
    else set(value + by);
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={count - 1}
      aria-valuenow={mod(value, count)}
      aria-valuetext={text}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && onEngage(true)}
      onBlur={() => onEngage(false)}
      className={cn(
        'absolute -translate-1/2 cursor-grab touch-none rounded-full outline-offset-2 outline-orange select-none focus-visible:outline-2 active:cursor-grabbing',
        className,
      )}
    >
      {children(angle(value))}
    </div>
  );
}

/** an index turning with its part, `at` mm from the centre of a part `size` mm across */
export function Index({
  size,
  at,
  r,
  angle,
  className,
}: {
  size: number;
  at: number;
  r: number;
  angle: number;
  className: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
      className={cn('absolute inset-0 size-full', turning, className)}
      style={{ rotate: `${angle}deg` }}
    >
      <circle cy={-at} r={r} />
    </svg>
  );
}

function useSlide(onPick: (at: number) => void, onEngage: (active: boolean) => void) {
  const travel = useRef<HTMLSpanElement>(null);
  const dragging = useRef(false);

  function pick(e: PointerEvent) {
    const rect = travel.current!.getBoundingClientRect();
    onPick(clamp((e.clientX - rect.left) / rect.width, 1));
  }

  function release() {
    dragging.current = false;
    onEngage(false);
  }

  return {
    travel,
    handlers: {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = true;
        onEngage(true);
        pick(e);
      },
      onPointerMove(e: PointerEvent) {
        if (dragging.current) pick(e);
      },
      onPointerUp: release,
      onPointerCancel: release,
      onFocus(e: FocusEvent<HTMLElement>) {
        if (e.currentTarget.matches(':focus-visible')) onEngage(true);
      },
      onBlur: () => onEngage(false),
    },
  };
}

interface SelectorProps {
  value: number;
  on: boolean;
  onChange: (value: number) => void;
  onEngage: (active: boolean) => void;
  className: string;
}

export function Selector({ value, on, onChange, onEngage, className }: SelectorProps) {
  const last = tabs.length - 1;
  const set = (next: number) => next !== value && onChange(next);
  const { travel, handlers } = useSlide((at) => set(Math.round(at * last)), onEngage);

  const lights: ReactNode[] = [];
  for (let i = 0; i <= last; i++)
    lights.push(
      <Led
        key={i}
        on={on && i === value}
        r={0.5}
        className="top-11"
        style={{ left: `${(i / last) * 100}%` }}
      />,
    );

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Screen"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={value}
      aria-valuetext={tabs[value].name}
      onKeyDown={(e) => {
        const by = arrow(e);
        if (by === undefined) return;
        e.preventDefault();
        set(clamp(value + by, last));
      }}
      {...handlers}
      className={cn(
        'cursor-pointer touch-none outline-offset-2 outline-orange select-none focus-visible:outline-2',
        'after:absolute after:-inset-15',
        className,
      )}
    >
      <span className={cn(m.slot, 'absolute top-58 left-9 h-26 w-170')} />
      <span ref={travel} className="absolute inset-x-22 inset-y-0">
        {lights}
        <span
          className={cn(
            m.thumb,
            'top-60 -left-22 h-22 w-44 transition-[translate] duration-150 ease-out motion-reduce:transition-none',
          )}
          style={{ translate: `calc(var(--mm) * ${value * 3.6})` }}
        >
          <svg aria-hidden viewBox="0 0 4.4 2.2" className="size-full">
            <path d="M1.4 .45v1.3M2.2 .45v1.3M3 .45v1.3" strokeWidth={0.26} />
          </svg>
        </span>
      </span>
    </div>
  );
}

interface FaderProps {
  screen: Screen;
  onChange: (scroll: number) => void;
  onEngage: (active: boolean) => void;
  className: string;
}

export function Fader({ screen, onChange, onEngage, className }: FaderProps) {
  const scroll = useSyncExternalStore(
    screen.subscribe,
    () => screen.get().scroll,
    () => 0,
  );
  const { travel, handlers } = useSlide(onChange, onEngage);

  let ticks = '';
  for (let i = 0; i <= 20; i++) ticks += `M${i * 4.2} 0v${i % 5 === 0 ? 2.4 : 1.4}`;

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Scroll"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(scroll * 100)}
      aria-valuetext={`${Math.round(scroll * 100)}%`}
      onKeyDown={(e) => {
        const by = arrow(e);
        if (by === undefined) return;
        e.preventDefault();
        onChange(clamp(scroll + by * 0.05, 1));
      }}
      {...handlers}
      className={cn(
        'cursor-pointer touch-none outline-offset-2 outline-orange select-none focus-visible:outline-2',
        className,
      )}
    >
      <span className={cn(m.slot, 'absolute inset-x-0 top-37.5 h-9')} />
      <span ref={travel} className="absolute inset-x-20 inset-y-0">
        {/* engraved 0.28 mm wide whatever the fader's length: the stroke is drawn unscaled */}
        <svg
          aria-hidden
          viewBox="0 0 84 2.4"
          preserveAspectRatio="none"
          className={cn(m.engrave, 'absolute inset-x-0 top-87 h-24 w-full overflow-visible')}
        >
          <path d={ticks} vectorEffect="non-scaling-stroke" />
        </svg>
        <span
          className={cn(m.fader, 'top-0 h-84 w-34 -translate-x-1/2')}
          style={{ left: `${scroll * 100}%` }}
        />
      </span>
    </div>
  );
}

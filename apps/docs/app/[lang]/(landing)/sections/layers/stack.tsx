'use client';
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { Led } from '../../ui/material';
import type { Frame } from '../../ui/sets';
import { Hint, Stage, framed } from '../../ui/stage';
import { card } from '../write/pose';
import { Card, Chip, type Part, mm } from './parts';
import { bay, bodies, chip, leds, pose, spares } from './pose';
import m from './parts.module.css';

/**
 * One kind of easing per kind of leg, each in and out, so a part rests for an instant at every
 * corner: quick off a surface and settling at the top, a firm start and a long settle along the
 * frame, fast into a seat or onto the floor, and a card drawn out of its reader.
 */
const ease = {
  lift: 'cubic-bezier(0.3, 0, 0.2, 1)',
  slide: 'cubic-bezier(0.45, 0, 0.2, 1)',
  set: 'cubic-bezier(0.2, 0, 0, 1)',
  pull: 'cubic-bezier(0.4, 0, 0.2, 1)',
};

/** idle swaps, in ms: one every `every`, the first `first` after the scroll-in has landed */
const idle = { every: 5000, first: 2500 };

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// a type, not an interface, so `framed()` takes it as a record
type Point = {
  x: number;
  y: number;
  z: number;
};

/** where a part is, and `h`, the lift its cast shows: at most 12 mm, so it stays a cue */
interface Spot extends Point {
  h: number;
}

/** one move square to the frame, `ms` long, changing what `to` gives */
interface Leg {
  ms: number;
  to: Partial<Spot>;
  easing: string;
}

/** a part's way: from `from`, `delay` ms after the swap starts, along its legs in turn */
interface Way {
  from: Spot;
  delay: number;
  legs: Leg[];
}

/**
 * How a part goes between a place on the floor in front of the stack and its seat, one leg at a
 * time: up, along x in front of the stack, along y onto its layer at its seat's x, right of the layer
 * above, and down. The arriving part sets off once the leaving one is on its way up, and the leaving
 * one takes the upper lane, so it draws over the arriving one where they pass. A card crosses the
 * reader at 12 mm and goes 8 mm along the rails into it.
 */
const cardWay = {
  in: (from: Point, seat: Point): Way => ({
    from: { ...from, h: 0 },
    delay: 220,
    legs: [
      { ms: 120, to: { z: 12, h: 12 }, easing: ease.lift },
      { ms: 200, to: { x: seat.x }, easing: ease.slide },
      { ms: 200, to: { y: seat.y - 8 }, easing: ease.slide },
      { ms: 100, to: { z: seat.z, h: 0 }, easing: ease.set },
      { ms: 100, to: { y: seat.y }, easing: ease.set },
    ],
  }),
  out: (seat: Point, to: Point): Way => ({
    from: { ...seat, h: 0 },
    delay: 0,
    legs: [
      { ms: 100, to: { y: seat.y - 8 }, easing: ease.pull },
      { ms: 120, to: { z: 20, h: 12 }, easing: ease.lift },
      { ms: 200, to: { y: to.y }, easing: ease.slide },
      { ms: 180, to: { x: to.x }, easing: ease.slide },
      { ms: 140, to: { z: to.z, h: 0 }, easing: ease.set },
    ],
  }),
  enter: (seat: Point): Way => ({
    from: { x: seat.x, y: seat.y - 8, z: 40, h: 12 },
    delay: 240,
    legs: [
      { ms: 440, to: { z: seat.z, h: 0 }, easing: ease.set },
      { ms: 100, to: { y: seat.y }, easing: ease.set },
    ],
  }),
};

/** a chip clears the socket's 2.6 mm frame at 6 mm and is pressed in along the normal */
const chipWay = {
  in: (from: Point, seat: Point): Way => ({
    from: { ...from, h: 0 },
    delay: 180,
    legs: [
      { ms: 140, to: { z: 6, h: 6 }, easing: ease.lift },
      { ms: 200, to: { x: seat.x }, easing: ease.slide },
      { ms: 200, to: { y: seat.y }, easing: ease.slide },
      { ms: 160, to: { z: seat.z, h: 0 }, easing: ease.set },
    ],
  }),
  out: (seat: Point, to: Point): Way => ({
    from: { ...seat, h: 0 },
    delay: 0,
    legs: [
      { ms: 160, to: { z: 16, h: 12 }, easing: ease.lift },
      { ms: 200, to: { y: to.y }, easing: ease.slide },
      { ms: 180, to: { x: to.x }, easing: ease.slide },
      { ms: 160, to: { z: to.z, h: 0 }, easing: ease.set },
    ],
  }),
  enter: (seat: Point): Way => ({
    from: { ...seat, z: 40, h: 12 },
    delay: 0,
    legs: [
      { ms: 440, to: { z: 6, h: 6 }, easing: ease.set },
      { ms: 160, to: { z: seat.z, h: 0 }, easing: ease.set },
    ],
  }),
};

/**
 * The seats you configure, each on its layer, named for what it takes. `at` is the seated part's top
 * left and its height off the face, `radius` its corners', and `way` how its parts move. On the
 * scroll-in the seated part comes down into its seat from 40 mm over it.
 */
const seats = {
  search: {
    label: 'Search engine',
    layer: 'board',
    w: chip.size,
    h: chip.size,
    thick: chip.thick,
    radius: 1.4,
    at: { x: chip.x - chip.size / 2, y: chip.y - chip.size / 2, z: 1.2 },
    led: leds.board,
    way: chipWay,
  },
  content: {
    label: 'Content source',
    layer: 'back',
    w: card.w,
    h: card.h,
    thick: card.thick,
    radius: 2.5,
    at: { x: bay.x - card.w / 2, y: bay.y - card.h / 2, z: 0.3 },
    led: leds.back,
    way: cardWay,
  },
} as const;

type Seat = keyof typeof seats;

/** when the scroll-in has landed both parts, in ms */
let landed = 0;
for (const { at, way } of Object.values(seats)) {
  const { delay, legs } = way.enter(at);
  let end = delay;
  for (const leg of legs) end += leg.ms;
  landed = Math.max(landed, end);
}

const round = (n: number) => String(Math.round(n * 100) / 100);

/** a seat's place `i`: the seat itself, then its spares on the floor */
function place(seat: Seat, frame: Frame, i: number): Point {
  const { layer, at } = seats[seat];
  return i === 0 ? at : { ...spares[frame][layer][i - 1], z: spares.z[layer] };
}

/** a seat's layer in a frame: px to its mm, and its face's top left */
function face(seat: Seat, frame: Frame) {
  const { x, z, lift, push, w, h, mm } = bodies[frame].find(
    (body) => body.layer === seats[seat].layer,
  )!;
  return {
    mm,
    at: `${round(x - w / 2)}px calc(var(--floor) - ${round(lift + push)}px) ${round(z - h)}px`,
  };
}

/**
 * A part's way as keyframes of `translate` from where it now stands, one per corner, each carrying the
 * easing of the leg it starts, and its cast's, which leaves it by 0.495 mm per mm of lift, as the key
 * falls, and fades as it goes. A leg that goes nowhere is dropped, and the later ones move up. It
 * returns when the part lands, in ms from the start of the swap.
 */
function fly(part: HTMLElement, seat: Seat, frame: Frame, way: Way) {
  const { thick } = seats[seat];
  const k = pose[frame].mm;
  const corners = [way.from];
  const legs: Leg[] = [];
  for (const leg of way.legs) {
    const at = corners[corners.length - 1];
    const next = { ...at, ...leg.to };
    if (next.x === at.x && next.y === at.y && next.z === at.z && next.h === at.h) continue;
    corners.push(next);
    legs.push(leg);
  }
  const to = corners[corners.length - 1];
  let duration = 0;
  for (const leg of legs) duration += leg.ms;

  const moves: Keyframe[] = [];
  const casts: Keyframe[] = [];
  let t = 0;
  for (let i = 0; i < corners.length; i++) {
    const { x, y, z, h } = corners[i];
    const offset = duration && t / duration;
    const easing = legs[i]?.easing ?? 'linear';
    moves.push({
      offset,
      easing,
      translate: `${round((x - to.x) * k)}px ${round((y - to.y) * k)}px ${round((z + thick) * k)}px`,
    });
    const c = 0.495 * (thick + h) * k;
    casts.push({
      offset,
      easing,
      translate: `${round(c)}px ${round(-c)}px ${round(-thick * k)}px`,
      opacity: 1 - h / 40,
    });
    if (legs[i]) t += legs[i].ms;
  }
  const timing = { delay: way.delay, duration, fill: 'backwards' } as const;
  part.animate(moves, timing);
  part.querySelector(`.${m.cast}`)?.animate(casts, timing);
  return way.delay + duration;
}

const frameOf = (inside: Element): Frame =>
  inside.closest('[data-stage]')!.clientWidth < 480 ? 'tall' : 'wide';

/**
 * The machine taken apart, each configurable layer holding one part in its seat and its spares
 * waiting over it; the parts, printed with their names, are the controls
 */
export function Stack({ options }: { options: Record<Seat, Part[]> }) {
  // the options in each seat's places: the seated one first
  const [order, setOrder] = useState({ search: [0, 1, 2], content: [0, 1, 2] });
  // a seat's light is off while a part comes into it
  const [lit, setLit] = useState({ search: true, content: true });
  const [used, setUsed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const parts = useRef<Record<Seat, (HTMLElement | null)[]>>({ search: [], content: [] });
  const swapping = useRef(new Set<Seat>());

  const light = (seat: Seat, on: boolean) => setLit((lit) => ({ ...lit, [seat]: on }));

  /** the chosen part goes into the seat, and the seated one takes its place among the spares */
  function plug(seat: Seat, option: number) {
    const from = order[seat];
    const spare = from.indexOf(option);
    if (spare === 0 || swapping.current.has(seat)) return;
    const next = [...from];
    next[0] = option;
    next[spare] = from[0];
    setOrder((order) => ({ ...order, [seat]: next }));
    if (reduced()) return;

    const frame = frameOf(root.current!);
    const { at, way } = seats[seat];
    const waiting = place(seat, frame, spare);
    const leaving = parts.current[seat][from[0]];
    const arriving = parts.current[seat][option];
    let end = 0;
    if (leaving) end = fly(leaving, seat, frame, way.out(at, waiting));
    if (arriving) end = Math.max(end, fly(arriving, seat, frame, way.in(waiting, at)));
    swapping.current.add(seat);
    light(seat, false);
    // the light comes back on as the last leg ends
    setTimeout(() => {
      swapping.current.delete(seat);
      light(seat, true);
    }, end);
  }

  // the scroll-in: the seated parts come down into their seats, and each light comes on as it lands
  const land = useEffectEvent((stage: Element) => {
    const frame = frameOf(stage);
    for (const seat of ['search', 'content'] as const) {
      const { at, way } = seats[seat];
      const part = parts.current[seat][order[seat][0]];
      if (!part) continue;
      const enter = way.enter(at);
      part.animate({ opacity: [0, 1] }, { duration: 160, delay: enter.delay, fill: 'backwards' });
      setTimeout(() => light(seat, true), fly(part, seat, frame, enter));
    }
  });
  useEffect(() => {
    const stage = root.current?.closest('[data-stage]');
    if (!stage?.hasAttribute('data-armed') || stage.hasAttribute('data-seen')) return;
    setLit({ search: false, content: false });
    const seen = new MutationObserver(() => {
      if (!stage.hasAttribute('data-seen')) return;
      seen.disconnect();
      land(stage);
    });
    seen.observe(stage, { attributeFilter: ['data-seen'] });
    return () => seen.disconnect();
  }, []);

  const turn = useEffectEvent((seat: Seat) =>
    plug(seat, (order[seat][0] + 1) % options[seat].length),
  );
  // a swap at every turn while half in view, not while pointed at or focused, until the first choice
  useEffect(() => {
    const stage = root.current?.closest('[data-stage]');
    if (!stage || used || reduced()) return;
    let turns = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!stage.matches(':hover, :focus-within')) turn(turns++ % 2 === 0 ? 'content' : 'search');
        wait(idle.every);
      }, ms);
    };
    // the first waits for the scroll-in to end
    const view = new IntersectionObserver(
      ([entry]) =>
        entry.intersectionRatio >= 0.5
          ? wait(turns === 0 ? landed + idle.first : idle.every)
          : clearTimeout(timer),
      { threshold: 0.5 },
    );
    view.observe(stage);
    return () => {
      view.disconnect();
      clearTimeout(timer);
    };
  }, [used]);

  const world: ReactNode[] = [];
  for (const seat of ['search', 'content'] as const) {
    const { label, w, h, thick, radius, led } = seats[seat];
    const mount = {
      '--part-w': String(w),
      '--part-h': String(h),
      '--thick': String(thick),
      '--radius': String(radius),
      ...framed({ wide: face(seat, 'wide'), tall: face(seat, 'tall') }),
    };

    const items: ReactNode[] = [];
    for (let i = 0; i < options[seat].length; i++) {
      const part = options[seat][i];
      const spot = order[seat].indexOf(i);
      const style = framed({ wide: place(seat, 'wide', spot), tall: place(seat, 'tall', spot) });
      items.push(
        <button
          key={part.name}
          ref={(element) => {
            parts.current[seat][i] = element;
          }}
          type="button"
          aria-pressed={spot === 0}
          className={m.part}
          style={style as CSSProperties}
          onClick={() => {
            setUsed(true);
            plug(seat, i);
          }}
        >
          <span className={m.cast} />
          <span className={m.lift}>
            {seat === 'search' ? <Chip part={part} /> : <Card part={part} />}
            <span className={m.ring} />
            {/* the hint rings the first content spare */}
            {seat === 'content' && spot === 1 && (
              <Hint used={used} wait={1200} className={m.hint} />
            )}
          </span>
        </button>,
      );
    }

    world.push(
      <div
        key={seat}
        role="group"
        aria-label={label}
        className={m.mount}
        style={mount as CSSProperties}
      >
        <Led
          on={lit[seat]}
          r={leds.r}
          className={m.led}
          style={{ left: mm(led.x), top: mm(led.y) }}
        />
        {items}
      </div>,
    );
  }

  return (
    <Stage set="layers">
      <div ref={root} className="[transform-style:preserve-3d]">
        {world}
      </div>
    </Stage>
  );
}

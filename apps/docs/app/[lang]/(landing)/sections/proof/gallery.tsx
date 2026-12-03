'use client';
import { type CSSProperties, useState } from 'react';
import { getImageProps } from 'next/image';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { ShowcaseObject } from '@/lib/showcases';
import { Key, mod } from '../../ui/material';
import m from '../../ui/material.module.css';
import { type Frame, sets } from '../../ui/sets';
import { Hint, move, near, replay } from '../../ui/stage';
import { hang } from './pose';
import s from './gallery.module.css';

export type Site = Required<ShowcaseObject>;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where a rect on the wall's plane, `out` px off it, lands in the frame: the camera faces the wall
 * square on, so a plane parallel to it maps to a rect, scaled by its distance.
 */
function project(frame: Frame, cx: number, cz: number, w: number, h: number, out: number): Rect {
  const { d, w: W, h: H, shift = 0 } = sets.proof[frame];
  const scale = d / (d - out);
  return {
    x: W / 2 + (cx - w / 2) * scale,
    y: H / 2 + shift - (cz + h / 2 - hang[frame].eye) * scale,
    w: w * scale,
    h: h * scale,
  };
}

/** the print of the work `k` places right of the front one */
function work(frame: Frame, k: number) {
  const g = hang[frame];
  const plate = g.print.w + 2 * g.margin;
  return project(frame, k * (plate + g.gap), g.eye, g.print.w, g.print.h, g.standoff + g.thick);
}

function label(frame: Frame) {
  const g = hang[frame];
  const plate = { w: g.print.w + 2 * g.margin, h: g.print.h + 2 * g.margin };
  const { w, h, below, standoff, thick } = g.label;
  return project(
    frame,
    -plate.w / 2 + w / 2,
    g.eye - plate.h / 2 - below - h / 2,
    w,
    h,
    standoff + thick,
  );
}

/** a rect of either frame as the vars `.at` reads, in px from the frame's centre */
function at(rect: (frame: Frame) => Rect) {
  const style: Record<string, string> = {};
  for (const frame of ['wide', 'tall'] as const) {
    const { w: W, h: H } = sets.proof[frame];
    const r = rect(frame);
    const f = frame[0];
    style[`--${f}x`] = (r.x - W / 2).toFixed(2);
    style[`--${f}y`] = (r.y - H / 2).toFixed(2);
    style[`--${f}w`] = r.w.toFixed(2);
    style[`--${f}h`] = r.h.toFixed(2);
    // the frame's light over the print: the frame-sized overlay, placed so it lies where it was rendered
    style[`--${f}size`] = `${((W / r.w) * 100).toFixed(3)}% ${((H / r.h) * 100).toFixed(3)}%`;
    style[`--${f}pos`] =
      `${((r.x / (W - r.w)) * 100).toFixed(3)}% ${((r.y / (H - r.h)) * 100).toFixed(3)}%`;
  }
  return style;
}

/** the windows the frames show: the front work's, and one each side */
const windows = [-1, 0, 1].map((k) => ({ k, style: at((frame) => work(frame, k)) }));
const plate = at(label);

export function Gallery({ sites }: { sites: Site[] }) {
  const [front, setFront] = useState(0);
  const [used, setUsed] = useState(false);
  const site = sites[front];

  return (
    <>
      {windows.map(({ k, style }) => {
        const item = sites[mod(front + k, sites.length)];
        // the front print is up to 400 px across, so its 2x is near the screenshot's own size
        const { src } = getImageProps({
          src: item.image,
          alt: '',
          width: 414,
          height: 217,
          quality: 50,
        }).props;
        return (
          <a
            key={k}
            href={item.url}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={`${item.name}, ${item.kind}`}
            className={cn(
              s.at,
              s.print,
              near,
              move.render,
              'outline-offset-2 outline-orange focus-visible:outline-2',
            )}
            style={
              {
                ...style,
                '--site': `url(${src})`,
                '--at': String(k === 0 ? 0 : 6),
              } as CSSProperties
            }
          />
        );
      })}

      {/* the label's machined plate: the front site's name and what it is, and the key that hangs the next */}
      <div
        className={cn(s.at, s.label, m.body, '[--spacing:calc(var(--mm)/10)]')}
        style={plate as CSSProperties}
      >
        <span
          aria-hidden
          className="absolute top-0 bottom-0 left-50 grid content-center gap-y-12 font-mono text-[length:calc(var(--mm)*3.6)] leading-none tracking-[-0.01em]"
        >
          <span className="text-ink">{site.name}</span>
          <span className="text-ink-muted">{site.kind}</span>
        </span>
        <Key
          label="Next site"
          icon={ArrowRight}
          // the whole label presses it, as the key alone is small on a phone
          className="top-1/2 left-520 after:-top-37 after:-right-36 after:-bottom-37 after:-left-476"
          onClick={(e) => {
            setFront(mod(front + 1, sites.length));
            setUsed(true);
            replay(e.currentTarget);
          }}
        />
        <Hint used={used} className="top-1/2 left-520 size-108 -translate-1/2 rounded-full" />
        <span aria-live="polite" className="sr-only">
          {site.name}
        </span>
      </div>
    </>
  );
}

'use client';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Hint, replay } from '../../ui/stage';
import { card, eject, led, light, machine } from './pose';
import s from './scene.module.css';

// rounded: JavaScriptCore's trigonometry differs from V8's in the last digits, and the style must
// hydrate as the server wrote it
const mm = (n: number) => `calc(var(--mm) * ${+n.toFixed(2)})`;

const rad = Math.PI / 180;
/** where the key's rays go for each millimetre they drop, across the floor: right and toward the camera */
const fall = {
  x: -Math.cos(light.az * rad) / Math.tan(light.el * rad),
  y: Math.sin(light.az * rad) / Math.tan(light.el * rad),
};
/** the key's direction, x right, y away from the camera, z up */
const key = {
  x: Math.cos(light.az * rad) * Math.cos(light.el * rad),
  y: Math.sin(light.az * rad) * Math.cos(light.el * rad),
  z: Math.sin(light.el * rad),
};
/** how much of the key a face turned `n` gets, against the card's top */
const lit = (n: { x: number; y: number }) =>
  String(1 - Math.max(0, n.x * key.x + n.y * key.y) / key.z);
/** how far a shadow's edge blurs for each millimetre it drops, from the sun's breadth */
const blur = (2 * Math.tan((light.angle / 2) * rad)) / Math.sin(light.el * rad) ** 2;

/** the height of the card's top face over the floor */
const over = card.lift + card.thick;
/** the card's top face, from the face's top, which the mount is level with */
const top = over - machine.depth;
const left = card.x - machine.w / 2 - card.w / 2;
/** how far the LED's glow spreads on the wall round its lens */
const glow = led.r * 4;

/**
 * The page as a card plugged into the machine's front wall. It slides in on the scroll-in and again
 * when the key over the slot is pressed. The wall's shadow lies across its root and stays with the
 * wall as it moves; its own shadow falls on the floor beyond its edges, out of the machine's.
 */
export function Card({ children }: { children: ReactNode }) {
  const [used, setUsed] = useState(false);
  // the wall's shadow on the card, and the machine's on the floor
  const band = (machine.depth - over) * fall.y;
  const pen = blur * (machine.depth - over);
  const floor = machine.depth * fall.y;
  return (
    <>
      {/* the card's shadow on the floor, kept out of the machine's, where the floor is in shade */}
      <div
        aria-hidden
        className={cn(s.lee, 'absolute')}
        style={
          {
            left: mm(left - 10),
            top: 0,
            width: mm(card.w + 20),
            height: mm(card.h + card.travel + 20),
            transform: `translateZ(${mm(-machine.depth)})`,
            '--from': mm(floor - (blur * machine.depth) / 2),
            '--to': mm(floor + (blur * machine.depth) / 2),
          } as CSSProperties
        }
      >
        <div
          className={cn(s.slide, s.cast, 'absolute rounded-[calc(var(--mm)*2.5)]')}
          style={{
            left: mm(10 + over * fall.x),
            top: mm(over * fall.y),
            width: mm(card.w),
            height: mm(card.h),
            filter: `blur(${mm((blur * over) / 2)})`,
          }}
        />
      </div>

      <div
        className={cn(s.slide, 'absolute [transform-style:preserve-3d]')}
        style={{ left: mm(left), top: 0, width: mm(card.w), height: mm(card.h) }}
      >
        {/* the connector, in the slot at rest */}
        <div
          aria-hidden
          className={cn(
            s.tongue,
            s.stock,
            'absolute overflow-hidden rounded-b-[calc(var(--mm)*0.6)]',
          )}
          style={
            {
              left: mm((card.w - card.neck) / 2),
              top: mm(-card.tongue),
              width: mm(card.neck),
              height: mm(card.tongue),
              transform: `translateZ(${mm(top)})`,
              '--length': mm(card.tongue),
            } as CSSProperties
          }
        >
          <span className={s.contacts} />
          <span
            className={cn(s.still, s.shade, 'absolute inset-x-0')}
            style={
              {
                top: mm(card.tongue),
                height: mm(band + pen / 2),
                '--edge': mm(pen),
              } as CSSProperties
            }
          />
        </div>

        {/* the card's edges, each as dark as the light leaves it */}
        <span
          aria-hidden
          className={cn(s.stock, s.edge, 'absolute origin-top')}
          style={
            {
              left: 0,
              top: mm(card.h),
              width: mm(card.w),
              height: mm(card.thick),
              transform: `translateZ(${mm(top)}) rotateX(-90deg)`,
              '--dark': lit({ x: 0, y: -1 }),
              '--side': '180deg',
            } as CSSProperties
          }
        />
        <span
          aria-hidden
          className={cn(s.stock, s.edge, 'absolute origin-left')}
          style={
            {
              left: mm(card.w),
              top: 0,
              width: mm(card.thick),
              height: mm(card.h),
              transform: `translateZ(${mm(top)}) rotateY(90deg)`,
              '--dark': lit({ x: 1, y: 0 }),
              '--side': '90deg',
            } as CSSProperties
          }
        />
        <span
          aria-hidden
          className={cn(s.stock, s.edge, 'absolute origin-left')}
          style={
            {
              left: 0,
              top: 0,
              width: mm(card.thick),
              height: mm(card.h),
              transform: `translateZ(${mm(top - card.thick)}) rotateY(-90deg)`,
              '--dark': lit({ x: -1, y: 0 }),
              '--side': '270deg',
            } as CSSProperties
          }
        />

        {/* the card's face: the page, and the wall's shadow across its root */}
        <div
          className={cn(
            s.stock,
            s.face,
            'absolute inset-0 overflow-hidden rounded-[calc(var(--mm)*2.5)]',
          )}
          style={{ transform: `translateZ(${mm(top)})` }}
        >
          <div
            className={cn(s.page, 'absolute')}
            style={
              {
                left: mm(4),
                top: mm(band + 1.5),
                width: `${(card.w - 8) * card.print}px`,
                '--print': card.print,
              } as CSSProperties
            }
          >
            {children}
          </div>
          <span
            aria-hidden
            className={cn(s.still, s.shade, 'absolute inset-x-0 top-0')}
            style={{ height: mm(band + pen / 2), '--edge': mm(pen) } as CSSProperties}
          />
        </div>
      </div>

      {/* the light by the slot and its glow on the wall, lit once the card is seated */}
      <span
        aria-hidden
        className={cn(s.led, 'absolute')}
        style={{
          left: mm(led.x - machine.w / 2 - glow),
          top: mm(-glow),
          width: mm(glow * 2),
          height: mm(glow * 2),
          transform: `translateZ(${mm(led.z - machine.depth)}) rotateX(-90deg) translateZ(${mm(0.05)})`,
        }}
      />

      {/* the key over the slot that takes the card out and puts it back, its hit area past its small
          cap */}
      <button
        type="button"
        aria-label="Rebuild"
        onClick={(e) => {
          replay(e.currentTarget);
          setUsed(true);
        }}
        className="absolute flex cursor-pointer items-center justify-center rounded-full text-(--legend) outline-offset-2 outline-orange before:absolute before:-inset-x-[calc(var(--mm)*1.5)] before:-top-[calc(var(--mm)*4.8)] before:-bottom-[calc(var(--mm)*5.8)] focus-visible:outline-2"
        style={{
          left: mm(eject.x - machine.w / 2 - eject.w / 2),
          top: mm(eject.y - machine.h - eject.h / 2),
          width: mm(eject.w),
          height: mm(eject.h),
          transform: `translateZ(${mm(eject.rise)})`,
        }}
      >
        <RotateCcw aria-hidden strokeWidth={1.8} style={{ width: mm(3.2), height: mm(3.2) }} />
      </button>
      <Hint
        used={used}
        wait={2500}
        className={cn(s.hint, 'rounded-full')}
        style={{
          left: mm(eject.x - machine.w / 2 - eject.w / 2 - 1.6),
          top: mm(eject.y - machine.h - eject.h / 2 - 1.6),
          width: mm(eject.w + 3.2),
          height: mm(eject.h + 3.2),
          transform: `translateZ(${mm(eject.rise + 0.05)})`,
        }}
      />
    </>
  );
}

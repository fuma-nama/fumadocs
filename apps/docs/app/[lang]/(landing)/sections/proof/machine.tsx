'use client';
import { useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Command, CornerDownLeft, Search, Sun } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { ShowcaseObject } from '@/lib/showcases';
import { Grille, Key, mod, Scale } from '../../ui/material';
import m from '../../ui/material.module.css';
import { Body, Hint, type Pose } from '../../ui/stage';
import { Index, Turn } from '../hero/parts';

export type Site = Required<ShowcaseObject>;

const millimetre = '[--mm:calc(var(--pw)*1px/300)] [--spacing:calc(var(--mm)/10)]';

let ticks = '';
for (let i = 0; i <= 20; i++) ticks += `M${i * 4.2} 0v${i % 5 === 0 ? 2.4 : 1.4}`;

const powered =
  '[[data-stage][data-armed]:not([data-seen])_&]:opacity-0 [[data-stage][data-seen]_&]:transition-opacity [[data-stage][data-seen]_&]:duration-1000 [[data-stage][data-seen]_&]:ease-out';

export function Machine({ wide, tall, sites }: { wide: Pose; tall: Pose; sites: Site[] }) {
  const [turns, setTurns] = useState(0);
  const [used, setUsed] = useState(false);
  const at = mod(turns, sites.length);
  const site = sites[at];

  return (
    // 8 mm corners and a 12 mm slab, at the pose's 1.8 px to the millimetre
    <Body
      wide={wide}
      tall={tall}
      baked
      radius={14.4}
      depth={22}
      className={millimetre}
      out={
        // most of it inside the slab
        <span
          className={cn(
            m.switch,
            millimetre,
            'absolute -top-20 left-2700 h-28 w-60 [transform:translateZ(-11px)]',
          )}
        />
      }
    >
      <div
        className={cn(
          m.glass,
          'absolute top-100 left-100 h-1750 w-2800 rounded-[calc(var(--mm)*4)]',
        )}
      >
        <a
          href={site.url}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={site.name}
          className={cn(
            powered,
            'absolute inset-40 overflow-hidden rounded-[calc(var(--mm)*1.6)] outline-offset-2 outline-orange focus-visible:outline-2',
          )}
        >
          {sites.map((item, i) => (
            <Image
              key={item.url}
              src={item.image}
              alt=""
              fill
              sizes="(min-width: 1780px) 660px, (min-width: 512px) 38vw, 76vw"
              className={cn(
                'object-contain transition-opacity ease-out motion-reduce:transition-none',
                i === at ? 'delay-150 duration-300' : 'opacity-0 duration-150',
              )}
            />
          ))}
        </a>
      </div>

      {/* a little higher than the hero's for the readout's second line, the lower row on the hero's
          line */}
      <div aria-hidden className="absolute top-1980 left-140 h-305 w-524">
        <div
          className={cn(
            m.glass,
            'absolute top-0 left-0 grid h-134 w-full content-center gap-y-10 rounded-[calc(var(--mm)*2.5)] px-24 font-mono text-[length:calc(var(--mm)*4.4)] leading-none tracking-[-0.01em]',
          )}
        >
          <span className={cn(powered, 'text-white/85')}>{site.name}</span>
          <span className={cn(powered, 'text-white/45')}>{site.kind}</span>
          <svg
            viewBox="-1 -1 2 2"
            className={cn(powered, 'absolute top-27 right-27 size-13 fill-orange')}
          >
            <circle r={1} />
          </svg>
        </div>
        <Grille className="absolute top-198 left-0 h-84 w-310" />
        <span className="absolute top-240 left-430 size-130 -translate-1/2 rounded-full">
          <Scale count={7} sweep={156} radius={4.9} angle={0} />
          <span className={cn(m.boss, m.encoderCollar, 'inset-32 [--h:0.8]')} />
          <span className={cn(m.boss, m.encoder, m.graphite, 'inset-42 [--h:5.2]')} />
        </span>
      </div>

      {/* the fader stays at rest: moving a part inside the turned face costs Gecko a frame of 120
          to 200 ms, where fading and turning parts cost none */}
      <div aria-hidden className="absolute top-2088 left-869 h-111 w-880">
        <span className={cn(m.slot, 'absolute inset-x-0 top-37.5 h-9')} />
        <span className="absolute inset-x-20 inset-y-0">
          <svg
            viewBox="0 0 84 2.4"
            preserveAspectRatio="none"
            className={cn(m.engrave, 'absolute inset-x-0 top-87 h-24 w-full overflow-visible')}
          >
            <path d={ticks} vectorEffect="non-scaling-stroke" />
          </svg>
          <span className={cn(m.fader, 'top-0 left-0 h-84 w-34 -translate-x-1/2')} />
        </span>
      </div>

      <div className="absolute top-1998 left-1902 h-264 w-958">
        <div inert className="absolute inset-0">
          <Key label="Previous page" icon={ArrowLeft} className="top-42 left-42" />
          <Key label="Next page" icon={ArrowRight} className="top-42 left-152" />
          <Key label="Dark mode" icon={Sun} className="top-42 left-262" />
          <Key label="Search shortcut" icon={Command} variant="dome" className="top-42 left-372" />
          <Key label="Scroll down" wide className="top-222 left-97" />
          <Key label="Enter" icon={CornerDownLeft} className="top-222 left-262" />
          <Key label="Search" icon={Search} variant="orange" className="top-222 left-372" />
          <span className="absolute top-132 left-556 size-124 -translate-1/2 rounded-full">
            <span className={cn(m.boss, m.knob, 'inset-0 [--h:1.3]')}>
              <Index size={12.4} at={4.7} r={0.42} angle={-75} className="fill-orange" />
              <span className={cn(m.boss, m.knobCap, 'inset-31 [--h:6]')} />
            </span>
          </span>
        </div>
        <Turn
          label="Showcased site"
          value={turns}
          count={sites.length}
          round
          text={`${site.name}, ${site.kind}`}
          angle={(value) => (value * 360) / sites.length}
          onChange={(value) => {
            setTurns(value);
            setUsed(true);
          }}
          onEngage={() => {}}
          className="top-132 left-828 size-260"
        >
          {(angle) => (
            <>
              <Scale count={31} sweep={300} radius={11.4} angle={angle} />
              <span className={cn(m.boss, m.collar, 'inset-66 [--h:0.8]')} />
              <span className={cn(m.boss, m.dial, m.orange, 'inset-85 [--h:7.6]')} />
            </>
          )}
        </Turn>
        <Hint used={used} className="top-132 left-828 size-300 -translate-1/2 rounded-full" />
      </div>
    </Body>
  );
}

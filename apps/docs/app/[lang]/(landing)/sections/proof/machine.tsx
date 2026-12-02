'use client';
import { useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/cn';
import type { ShowcaseObject } from '@/lib/showcases';
import { Grille, mod, Scale } from '../../ui/material';
import m from '../../ui/material.module.css';
import { Body, Hint, type Pose } from '../../ui/stage';
import { Turn } from '../hero/parts';

export type Site = Required<ShowcaseObject>;

const millimetre = '[--mm:calc(var(--pw)*1px/300)] [--spacing:calc(var(--mm)/10)]';

const powered =
  '[[data-stage][data-armed]:not([data-seen])_&]:opacity-0 [[data-stage][data-seen]_&]:transition-opacity [[data-stage][data-seen]_&]:duration-1000 [[data-stage][data-seen]_&]:ease-out';

export function Machine({ wide, tall, sites }: { wide: Pose; tall: Pose; sites: Site[] }) {
  const [turns, setTurns] = useState(0);
  const [used, setUsed] = useState(false);
  const at = mod(turns, sites.length);
  const site = sites[at];

  return (
    // 8 mm corners and a 12 mm slab, at the pose's 2.2 px to the millimetre
    <Body
      wide={wide}
      tall={tall}
      baked
      radius={17.6}
      depth={26}
      className={millimetre}
      out={
        // most of it inside the slab
        <span
          className={cn(
            m.switch,
            millimetre,
            'absolute -top-20 left-2700 h-28 w-60 [transform:translateZ(-13px)]',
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

      {/* the chin holds only what reports and turns the site on screen: its name on the readout, and
          the dial, both on the chin's centre line, the dial's scale on the glass's right edge */}
      <div
        aria-hidden
        className={cn(
          m.glass,
          'absolute top-1968 left-140 grid h-134 w-524 content-center gap-y-10 rounded-[calc(var(--mm)*2.5)] px-24 font-mono text-[length:calc(var(--mm)*4.4)] leading-none tracking-[-0.01em]',
        )}
      >
        <span className={cn(powered, 'text-white/85')}>{site.name}</span>
        <span className={cn(powered, 'text-white/45')}>{site.kind}</span>
      </div>
      <Grille className="absolute top-1993 left-724 h-84 w-310" />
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
        className="top-2035 left-2770 size-260"
      >
        {(angle) => (
          <>
            <Scale count={31} sweep={300} radius={11.4} angle={angle} />
            <span className={cn(m.boss, m.collar, 'inset-66 [--h:0.8]')} />
            <span className={cn(m.boss, m.dial, 'inset-85 [--h:7.6]')} />
          </>
        )}
      </Turn>
      <Hint used={used} className="top-2035 left-2770 size-300 -translate-1/2 rounded-full" />
    </Body>
  );
}

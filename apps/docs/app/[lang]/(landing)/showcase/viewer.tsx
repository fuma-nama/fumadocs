'use client';
import { type CSSProperties, useState } from 'react';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Grille, Key, Led, mod } from '../ui/material';
import m from '../ui/material.module.css';
import { Body, Hint, type Pose } from '../ui/stage';
import type { Site } from '../sections/proof/machine';

const millimetre = '[--mm:calc(var(--pw)*1px/220)] [--spacing:calc(var(--mm)/10)]';

/** in 0.1 mm of the screen's picture, so the pile sits inside it with an even inset all round */
const pile = { scale: 0.66, inset: 60, x: 133, y: 56 };

export function Viewer({ wide, tall, sites }: { wide: Pose; tall: Pose; sites: Site[] }) {
  const [at, setAt] = useState(0);
  const [used, setUsed] = useState(false);
  const site = sites[at];

  return (
    <Body wide={wide} tall={tall} radius={18} depth={20} className={millimetre} baked>
      <div
        className={cn(
          m.glass,
          'absolute top-100 left-100 h-1100 w-2000 rounded-[calc(var(--mm)*3)]',
        )}
      >
        <div className="absolute inset-40 isolate overflow-hidden rounded-[calc(var(--mm)*1.2)]">
          {sites.map((item, i) => {
            const place = mod(i - at, sites.length);
            const shot = (
              <Image
                src={item.image}
                alt=""
                fill
                sizes="(min-width: 1280px) 400px, 80vw"
                className="object-cover"
              />
            );
            const style = {
              '--x': String(pile.inset + place * pile.x),
              '--y': String(pile.inset + place * pile.y),
              '--s': String(pile.scale),
              zIndex: sites.length - place,
              // once the key is used, the pile moves as one
              transitionDelay: used || place === 0 ? '0ms' : `${200 + place * 110}ms`,
            } as CSSProperties;
            return (
              <div key={item.url} style={style} className={cn(card, place === 0 ? first : rest)}>
                {place === 0 ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={`${item.name}, ${item.kind}`}
                    className="absolute inset-0 rounded-[inherit] -outline-offset-2 outline-orange focus-visible:outline-2"
                  >
                    {shot}
                  </a>
                ) : (
                  <span aria-hidden className="absolute inset-0">
                    {shot}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div
        aria-hidden
        className={cn(
          m.glass,
          'absolute top-1315 left-100 grid h-220 w-820 content-center gap-y-14 rounded-[calc(var(--mm)*2.5)] px-28 font-mono text-[length:calc(var(--mm)*4.6)] leading-none tracking-[-0.01em]',
        )}
      >
        <span className="truncate text-white/85">{site.name}</span>
        <span className="truncate text-white/45">{site.kind}</span>
      </div>
      {sites.map((item, i) => (
        <Led
          key={item.url}
          on={i === at}
          r={0.55}
          className="top-1425"
          style={{ left: `calc(var(--spacing) * ${1060 + i * 90})` }}
        />
      ))}
      <Grille className="absolute top-1383 left-1480 h-84 w-310" />
      <Key
        label="Next site"
        icon={ArrowRight}
        variant="orange"
        wide
        className="top-1425 left-1990"
        onClick={() => {
          setAt(mod(at + 1, sites.length));
          setUsed(true);
        }}
      />
      <Hint used={used} className="top-1425 left-1990 h-128 w-238 -translate-1/2 rounded-full" />
      <span aria-live="polite" className="sr-only">
        {site.name}
      </span>
    </Body>
  );
}

const card = cn(
  'absolute inset-0 origin-top-left overflow-hidden rounded-[calc(var(--mm)*2)] bg-black ring-1 ring-white/20 shadow-[calc(var(--mm)*1)_calc(var(--mm)*1.5)_calc(var(--mm)*3)_rgb(0_0_0/0.6)]',
  '[transform:translate(calc(var(--spacing)*var(--x)),calc(var(--spacing)*var(--y)))_scale(var(--s))]',
  // the moves play once the scene has been seen, so arming it doesn't
  '[[data-stage][data-seen]_&]:transition-[transform,opacity] [[data-stage][data-seen]_&]:[transition-duration:550ms,250ms] [[data-stage][data-seen]_&]:ease-[cubic-bezier(0.3,0,0.2,1)] motion-reduce:transition-none',
);

const first =
  '[[data-stage][data-armed]:not([data-seen])_&]:[transform:none] [[data-stage][data-armed]:not([data-seen])_&]:rounded-none [[data-stage][data-armed]:not([data-seen])_&]:ring-0';

const rest =
  '[[data-stage][data-armed]:not([data-seen])_&]:opacity-0 [[data-stage][data-armed]:not([data-seen])_&]:[transform:translate(calc(var(--spacing)*var(--x)),calc(var(--spacing)*var(--y)))_scale(calc(var(--s)*0.9))]';

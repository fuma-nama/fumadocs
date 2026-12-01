'use client';
import { type CSSProperties, type ReactNode, useRef, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import m from '../../ui/material.module.css';
import { Body, Hint, type Pose } from '../../ui/stage';
import { Grille, Led } from '../../ui/material';
import s from './board.module.css';

export interface Row {
  label: string;
  icon: ReactNode;
  reel: { name: string; lang?: string }[];
}

/** the position on each row's reel, and the guide each row links to */
export interface Combination {
  at: number[];
  href: string[];
}

function Unit({ name, lang, at }: { name: string; lang?: string; at: number }) {
  const [shown, setShown] = useState({
    name,
    lang,
    from: { name: '', lang: undefined as string | undefined },
  });
  if (shown.name !== name) setShown({ name, lang, from: { name: shown.name, lang: shown.lang } });

  const face = (text: string, textLang: string | undefined, className: string) => (
    <span lang={textLang} className={cn(s.face, className)}>
      {text}
    </span>
  );
  const style = { '--at': String(at) } as CSSProperties;
  return (
    <span
      className={cn(
        s.unit,
        'block h-full font-mono text-[19px] tracking-[0.01em] @max-[480px]:text-[13px]',
      )}
      style={style}
    >
      {face(name, lang, '')}
      {/* keyed by the flip, so every change plays it again */}
      <span key={`${shown.from.name}>${name}`} aria-hidden className="contents">
        {face(shown.from.name, shown.from.lang, cn(s.bottom, s.held))}
        {face(shown.from.name, shown.from.lang, cn(s.top, s.fold))}
        {face(name, lang, cn(s.bottom, s.unfold))}
      </span>
    </span>
  );
}

export function Board({
  rows,
  combinations,
  wide,
  tall,
}: {
  rows: Row[];
  combinations: Combination[];
  wide: Pose;
  tall: Pose;
}) {
  const [at, setAt] = useState(0);
  const [pulled, setPulled] = useState(false);
  const knob = useRef<HTMLSpanElement>(null);
  const pull = useRef<Animation>(null);
  const combination = combinations[at];

  return (
    <Body wide={wide} tall={tall} radius={16} baked>
      <div className="absolute top-[22px] right-[84px] bottom-[52px] left-[20px] grid grid-rows-3 gap-[12px] @max-[480px]:right-[58px] @max-[480px]:bottom-[40px] @max-[480px]:left-[14px] @max-[480px]:gap-[8px]">
        {rows.map((row, i) => {
          const item = row.reel[combination.at[i]];
          return (
            <div key={row.label} className="flex min-h-0 items-center gap-[12px]">
              <span
                aria-hidden
                className="grid size-[22px] shrink-0 place-items-center text-(--engrave) [&_svg]:size-[18px] [&_svg]:stroke-[1.6] @max-[480px]:[&_svg]:size-[14px]"
              >
                {row.icon}
              </span>
              <Link
                href={combination.href[i]}
                prefetch={false}
                aria-label={`${row.label}: ${item.name}`}
                className="block h-full min-w-0 flex-1 rounded-[5px] outline-offset-2 outline-orange focus-visible:outline-2"
              >
                <Unit name={item.name} lang={item.lang} at={i} />
              </Link>
            </div>
          );
        })}
      </div>
      <div className="absolute top-[38px] right-[24px] bottom-[52px] w-[44px] [--spacing:calc(var(--mm)/10)] @max-[480px]:top-[32px] @max-[480px]:right-[15px] @max-[480px]:bottom-[40px] @max-[480px]:w-[34px]">
        <span className={cn(m.slot, 'absolute inset-y-[18px] left-1/2 w-[8px] -translate-x-1/2')} />
        <button
          type="button"
          aria-label="Flip to the next stack"
          onClick={() => {
            setAt((at + 1) % combinations.length);
            setPulled(true);
            // one whole pull down the track and back; a click during it only flips the board
            if (pull.current?.playState === 'running') return;
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            pull.current =
              knob.current?.animate([{ top: 'calc(100% - 44px)', offset: 0.45 }], {
                duration: 440,
                easing: 'cubic-bezier(0.3, 0, 0.2, 1)',
              }) ?? null;
          }}
          className="absolute inset-0 cursor-pointer rounded-[8px] outline-offset-2 outline-orange focus-visible:outline-2"
        >
          {/* centred by margin: the switch's press owns `translate` */}
          <span
            ref={knob}
            className={cn(m.switch, 'absolute inset-x-0 top-[18px] mx-auto h-[26px] w-[36px]')}
          />
          <Hint
            used={pulled}
            className="top-[13px] left-1/2 h-[36px] w-[46px] -translate-x-1/2 rounded-[11px]"
          />
        </button>
      </div>
      <Grille className="absolute bottom-[18px] left-[20px] h-84 w-310 [--spacing:calc(var(--mm)/10)] @max-[480px]:bottom-[12px] @max-[480px]:left-[14px]" />
      <Led
        on
        r={0.6}
        className="bottom-[18px] left-[90px] [--spacing:calc(var(--mm)/10)] @max-[480px]:hidden"
      />
    </Body>
  );
}

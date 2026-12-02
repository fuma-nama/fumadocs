'use client';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { Hint, move, replay } from '../../ui/stage';
import m from '../../ui/material.module.css';

export function Cartridge({ file, source }: { file: string; source: string[] }) {
  const [used, setUsed] = useState(false);
  const layers = [];
  for (let i = 1; i <= 7; i++)
    layers.push(
      <span
        key={i}
        className="absolute inset-0 rounded-[8px] bg-body"
        style={{ transform: `translateZ(${-i * 2}px)` }}
      />,
    );
  return (
    <button
      type="button"
      aria-label="Rebuild"
      onClick={(e) => {
        replay(e.currentTarget);
        setUsed(true);
      }}
      className={cn(
        move.seat,
        'pointer-events-auto absolute -top-[66px] left-[58%] h-[104px] @max-[480px]:left-[40%] w-[120px] cursor-pointer rounded-[8px] text-start [transform-style:preserve-3d] [transform:translateZ(-6px)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange',
      )}
    >
      {layers}
      <span
        className={cn(
          m.body,
          'absolute inset-0 grid grid-rows-[10px_auto] gap-[5px] rounded-[8px] px-[8px] pt-[6px] [--h:0] [--mm:2px]',
        )}
      >
        <span
          aria-hidden
          className="mx-[14px] rounded-[2px] bg-[repeating-linear-gradient(to_right,rgb(var(--shade)/0.28)_0_1px,transparent_1px_4px)]"
        />
        <span className="block overflow-hidden rounded-[4px] bg-seat p-[3px] shadow-[inset_1px_1px_1.5px_rgb(var(--shade)/0.3),inset_-0.5px_-0.5px_0_var(--rim)]">
          <span className="block rounded-[2px] bg-cap px-[5px] py-[4px] text-ink">
            <span className="block font-mono text-[7px] leading-none font-semibold">{file}</span>
            <span className="mt-[3px] block font-mono text-[4.6px] leading-[1.3] whitespace-pre text-ink/75">
              {source.join('\n')}
            </span>
          </span>
        </span>
      </span>
      <Hint used={used} className="-inset-[5px] rounded-[12px]" />
    </button>
  );
}

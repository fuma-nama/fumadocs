'use client';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { Bot, Eye } from 'lucide-react';
import { cn } from '@/lib/cn';
import m from '../../ui/material.module.css';
import { Body, Hint, move, type Pose, Screen } from '../../ui/stage';
import { Grille, Led } from '../../ui/material';

export function Reader({
  wide,
  tall,
  page,
  markdown,
  path,
  size,
}: {
  wide: Pose;
  tall: Pose;
  page: ReactNode;
  markdown: string;
  path: string;
  size: string;
}) {
  const [agent, setAgent] = useState(true);
  const [used, setUsed] = useState(false);
  const sweep =
    'transition-[clip-path,translate] duration-900 ease-[cubic-bezier(0.3,0,0.2,1)] motion-reduce:transition-none';

  return (
    <Body wide={wide} tall={tall} radius={20} baked>
      <Screen className="inset-x-[14px] top-[14px] bottom-[92px] @max-[480px]:bottom-[74px]">
        <div data-agent={agent || undefined} className="group/view relative overflow-hidden">
          <div className={cn(move.render, 'isolate h-full overflow-hidden p-4 [zoom:0.62]')}>
            {page}
          </div>
          <pre
            className={cn(
              move.render,
              sweep,
              'absolute inset-0 overflow-hidden bg-fd-card p-3.5 font-mono text-[9px] leading-normal @max-[480px]:p-2.5 @max-[480px]:text-[7px] whitespace-pre-wrap text-fd-foreground [clip-path:inset(0_0_100%_0)] group-data-agent/view:[clip-path:inset(0)] [font-variant-ligatures:none]',
            )}
            style={{ '--at': '20' } as CSSProperties}
          >
            {markdown}
          </pre>
          {/* rests just outside the screen at either end */}
          <span
            aria-hidden
            className={cn(
              move.scan,
              sweep,
              'pointer-events-none absolute inset-x-0 top-0 h-[calc(100%+4px)] translate-y-0 group-data-agent/view:translate-y-full',
            )}
            style={{ '--at': '20' } as CSSProperties}
          >
            <span className="absolute inset-x-0 -top-[26px] h-[24px] bg-linear-to-b from-transparent to-fd-foreground/8" />
            <span className="absolute inset-x-0 -top-[2px] h-[1.5px] bg-fd-foreground/60" />
          </span>
        </div>
      </Screen>
      <div className="absolute inset-x-[20px] bottom-0 h-[92px] [--spacing:calc(var(--mm)/10)] @max-[480px]:inset-x-[16px] @max-[480px]:h-[74px]">
        <div
          className={cn(
            m.glass,
            'absolute top-[18px] right-[100px] left-0 grid gap-[5px] rounded-[5px] px-[9px] py-[7px] font-mono text-[7.5px] leading-none tracking-[0.01em] text-white/85 @max-[480px]:top-[16px] @max-[480px]:right-[92px] @max-[480px]:text-[6.5px]',
          )}
        >
          <span className="truncate">
            GET{' '}
            <span className="@max-[480px]:hidden">{path.slice(0, path.lastIndexOf('/') + 1)}</span>
            <span className="hidden @max-[480px]:inline">…/</span>
            {path.slice(path.lastIndexOf('/') + 1)}
          </span>
          <span className="text-white/45">{size}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={agent}
          aria-label="Show the page as agents read it"
          onClick={() => {
            setAgent(!agent);
            setUsed(true);
          }}
          className="absolute top-[18px] right-0 flex h-[34px] w-[84px] cursor-pointer items-center justify-between rounded-full outline-offset-2 outline-orange focus-visible:outline-2 @max-[480px]:top-[16px] @max-[480px]:w-[78px]"
        >
          <Eye aria-hidden strokeWidth={1.6} className="size-[13px] text-(--engrave)" />
          <span className={cn(m.slot, 'relative h-[12px] w-[40px]')}>
            <span
              className={cn(
                m.thumb,
                m.orange,
                '-top-[2px] left-0 h-[16px] w-[22px] transition-[translate] duration-300 ease-out motion-reduce:transition-none',
                agent && 'translate-x-[18px]',
              )}
            >
              <svg aria-hidden viewBox="0 0 4.4 2.2" className="size-full">
                <path d="M1.4 .45v1.3M2.2 .45v1.3M3 .45v1.3" strokeWidth={0.26} />
              </svg>
            </span>
          </span>
          <Bot aria-hidden strokeWidth={1.6} className="size-[13px] text-(--engrave)" />
          <Hint used={used} className="-inset-[5px] rounded-full" />
        </button>
        <Grille className="absolute top-[64px] left-0 h-84 w-310 @max-[480px]:hidden" />
        <Led on r={0.6} className="top-[73px] left-[78px] @max-[480px]:hidden" />
      </div>
    </Body>
  );
}

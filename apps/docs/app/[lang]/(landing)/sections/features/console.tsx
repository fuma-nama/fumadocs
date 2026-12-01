'use client';
import {
  type ComponentProps,
  type CSSProperties,
  lazy,
  type ReactNode,
  Suspense,
  useState,
} from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Feedback } from '@/components/feedback/client';
import { cn } from '@/lib/cn';
import { Grille, Key } from '../../ui/material';
import m from '../../ui/material.module.css';
import { Body, Hint, move, Pane, Stage } from '../../ui/stage';
import { text } from '../../ui/story';
import { pose } from './pose';

export interface Feature {
  name: string;
  line: string;
  href: string;
  /**
   * Composed for the risen pane (400 by 270). Its element with `data-pad` is the pad's crop: that
   * element, or the parts its selector picks in it.
   */
  preview: ReactNode;
}

/** baked in either theme by `scripts/landing-thumbs.ts` */
function thumb(name: string, theme: 'light' | 'dark') {
  return `/landing/features/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${theme}.jpg`;
}

export function Console({ features }: { features: Feature[] }) {
  const [at, setAt] = useState(0);
  const [used, setUsed] = useState(false);
  const chosen = features[at];

  return (
    <div className="grid gap-4">
      <Stage set="features">
        <Body
          wide={pose.wide}
          tall={pose.tall}
          baked
          radius={22}
          out={
            // keyed by the feature, so each choice rises again
            <Pane
              key={chosen.name}
              rise={110}
              className="pointer-events-none! -top-[60px] left-[56px] h-[230px] w-[340px] @max-[480px]:top-[14px] @max-[480px]:left-[20px] @max-[480px]:h-[150px] @max-[480px]:w-[200px]"
            >
              <div
                inert
                className="h-[270px] w-[400px] overflow-hidden p-5 text-sm [zoom:0.85] @max-[480px]:h-[300px] @max-[480px]:[zoom:0.5]"
              >
                {chosen.preview}
              </div>
            </Pane>
          }
        >
          <div className="absolute top-[24px] bottom-[24px] left-[24px] grid w-[456px] grid-cols-4 grid-rows-3 gap-[12px] @max-[480px]:top-[12px] @max-[480px]:bottom-[12px] @max-[480px]:left-[12px] @max-[480px]:w-[220px] @max-[480px]:gap-[6px]">
            {features.map((item, i) => (
              <button
                key={item.name}
                type="button"
                aria-label={`Show ${item.name}`}
                aria-pressed={i === at}
                onClick={() => setAt(i)}
                className={cn(
                  m.glass,
                  'relative cursor-pointer overflow-hidden rounded-[8px] p-[4px] outline-offset-2 outline-orange focus-visible:outline-2 @max-[480px]:rounded-[5px] @max-[480px]:p-[2px]',
                )}
              >
                <span
                  className={cn(
                    move.render,
                    'flex size-full flex-col overflow-hidden rounded-[4px] bg-fd-card text-fd-foreground transition-opacity duration-300',
                    i === at && 'opacity-0',
                  )}
                  style={{ '--at': String((i % 4) + Math.floor(i / 4)) } as CSSProperties}
                >
                  <span className="relative min-h-0 flex-1 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element -- baked thumbnails */}
                    <img
                      src={thumb(item.name, 'light')}
                      alt=""
                      loading="lazy"
                      className="absolute inset-0 size-full object-cover object-top dark:hidden"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element -- baked thumbnails */}
                    <img
                      src={thumb(item.name, 'dark')}
                      alt=""
                      loading="lazy"
                      className="absolute inset-0 hidden size-full object-cover object-top dark:block"
                    />
                  </span>
                  <span className="truncate border-t border-fd-border px-[6px] py-[4px] text-start text-[10px] leading-none font-medium @max-[480px]:px-[3px] @max-[480px]:py-[2px] @max-[480px]:text-[6px]">
                    {item.name}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="absolute top-[24px] right-[24px] bottom-[24px] flex w-[168px] flex-col items-center justify-between [--spacing:calc(var(--mm)/10)] @max-[480px]:top-[12px] @max-[480px]:right-[12px] @max-[480px]:bottom-[12px] @max-[480px]:w-[74px]">
            <div className="flex w-full flex-col items-center gap-[16px]">
              <div
                className={cn(
                  m.glass,
                  'w-full truncate rounded-[5px] px-[10px] py-[9px] font-mono text-[10px] leading-none tracking-[0.02em] text-white/85 @max-[480px]:px-[5px] @max-[480px]:text-[6px]',
                )}
              >
                {chosen.name}
              </div>
              <span className="relative h-84 w-310 @max-[480px]:hidden">
                <Grille className="absolute inset-0 size-full" />
              </span>
            </div>
            <span className="relative size-160 @max-[480px]:size-124">
              <Key
                label="Show the next feature"
                icon={ArrowRight}
                variant="orange"
                onClick={() => {
                  setAt((at + 1) % features.length);
                  setUsed(true);
                }}
                className="top-1/2 left-1/2"
              />
              <Hint used={used} className="top-1/2 left-1/2 size-124 -translate-1/2 rounded-full" />
            </span>
          </div>
        </Body>
      </Stage>
      <p className={cn(text.readout, 'flex flex-wrap items-baseline gap-x-4 gap-y-1')}>
        <span className="text-ink">{chosen.name}</span>
        <span className="text-ink-muted">{chosen.line}</span>
        <Link
          href={chosen.href}
          prefetch={false}
          className="group/docs inline-flex items-center gap-1.5 hover:underline hover:underline-offset-4"
        >
          {chosen.href}
          <ArrowRight
            aria-hidden
            className="size-3 transition-transform group-hover/docs:translate-x-0.5"
          />
        </Link>
      </p>
    </div>
  );
}

/** heavy client code, loaded only when its pane rises */
const AsyncAPIPage = lazy(() =>
  import('@/components/asyncapi-page').then((mod) => ({ default: mod.AsyncAPIPage })),
);
const PlanetStory = lazy(() =>
  import('./planet/planet.story').then((mod) => ({ default: mod.story.WithControl })),
);

export function AsyncAPIPreview(props: ComponentProps<typeof AsyncAPIPage>) {
  return (
    <Suspense>
      <AsyncAPIPage {...props} />
    </Suspense>
  );
}

export function StoryPreview() {
  return (
    <Suspense>
      <PlanetStory />
    </Suspense>
  );
}

/** `Feedback` has no prop for an answer chosen, so the preview presses its Good button. */
export function FeedbackPreview(props: ComponentProps<typeof Feedback>) {
  return (
    <div
      ref={(element) => element?.querySelector<HTMLButtonElement>('.border-y button')?.click()}
      className="contents"
    >
      <Feedback {...props} />
    </div>
  );
}

'use client';
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  Suspense,
  use,
  useDeferredValue,
  useState,
} from 'react';
import { ArrowRight } from 'lucide-react';
import type { AsyncAPIPageProps } from '@fumadocs/asyncapi/ui';
import { Feedback } from '@/components/feedback/client';
import { cn } from '@/lib/cn';
import { Grille, Key } from '../../ui/material';
import m from '../../ui/material.module.css';
import { Body, Hint, move, near, Pane, Stage } from '../../ui/stage';
import { Go, text } from '../../ui/story';
import { story } from './planet/planet.story';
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
  return `url(/landing/features/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${theme}.jpg)`;
}

export function Console({ features }: { features: Feature[] }) {
  const [at, setAt] = useState(0);
  const [used, setUsed] = useState(false);
  // a preview that suspends while its code or fonts load leaves the last pane up until it can rise
  // whole
  const chosen = features[useDeferredValue(at)];

  return (
    <div className="grid gap-4" onPointerEnter={prefetch} onFocus={prefetch}>
      <Stage set="features">
        <Body
          wide={pose.wide}
          tall={pose.tall}
          baked
          radius={22}
          out={
            <Suspense>
              {/* keyed by the feature, so each choice rises again */}
              <Pane
                key={chosen.name}
                rise={110}
                className="pointer-events-none! -top-[60px] left-[56px] h-[230px] w-[340px] @max-[480px]:top-[14px] @max-[480px]:left-[20px] @max-[480px]:h-[150px] @max-[480px]:w-[200px]"
              >
                <div
                  inert
                  // WebKit's lazy loader takes a posed pane for out of view and never loads its images
                  ref={(element) => {
                    const images =
                      element?.querySelectorAll<HTMLImageElement>('img[loading="lazy"]');
                    for (const image of images ?? []) image.loading = 'eager';
                  }}
                  className="h-[270px] w-[400px] overflow-hidden p-5 text-sm [zoom:0.85] @max-[480px]:h-[300px] @max-[480px]:[zoom:0.5]"
                >
                  {chosen.preview}
                </div>
              </Pane>
            </Suspense>
          }
        >
          <div className="absolute top-[24px] bottom-[24px] left-[24px] grid w-[520px] grid-cols-4 grid-rows-3 gap-[12px] @max-[480px]:top-[12px] @max-[480px]:bottom-[12px] @max-[480px]:left-[12px] @max-[480px]:w-[246px] @max-[480px]:gap-[6px]">
            {features.map((item, i) => (
              <button
                key={item.name}
                type="button"
                aria-label={`Show ${item.name}`}
                aria-pressed={i === at}
                onClick={() => setAt(i)}
                className={cn(
                  // the chosen pad's screen is the risen pane, so its seat lies open
                  i === at
                    ? 'bg-seat shadow-[inset_1px_1px_1.5px_rgb(var(--shade)/0.3),inset_-0.5px_-0.5px_0_var(--rim)]'
                    : m.glass,
                  'relative cursor-pointer overflow-hidden rounded-[8px] p-[2px] outline-offset-2 outline-orange focus-visible:outline-2 @max-[480px]:rounded-[5px] @max-[480px]:p-px',
                )}
              >
                <span
                  className={cn(
                    move.render,
                    'flex size-full flex-col overflow-hidden rounded-[6px] bg-fd-card @max-[480px]:rounded-[4px] text-fd-foreground transition-opacity duration-300',
                    i === at && 'opacity-0',
                  )}
                  style={{ '--at': String((i % 4) + Math.floor(i / 4)) } as CSSProperties}
                >
                  <span
                    className={cn(
                      near,
                      'min-h-0 flex-1 bg-(image:--light) bg-cover bg-top dark:bg-(image:--dark)',
                    )}
                    style={
                      {
                        '--light': thumb(item.name, 'light'),
                        '--dark': thumb(item.name, 'dark'),
                      } as CSSProperties
                    }
                  />
                  <span className="truncate border-t border-fd-border px-[6px] py-[4px] text-start text-[10px] leading-none font-medium @max-[480px]:px-[3px] @max-[480px]:py-[2px] @max-[480px]:text-[6px]">
                    {item.name}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {/* the chosen feature's name is on the pane's caption under the card, so the panel holds
              only the grille and the key that steps through them */}
          <div className="absolute top-[24px] right-[24px] bottom-[24px] flex w-[96px] flex-col items-center justify-between [--spacing:calc(var(--mm)/10)] @max-[480px]:top-[12px] @max-[480px]:right-[12px] @max-[480px]:bottom-[12px] @max-[480px]:w-[48px] @max-[480px]:justify-end">
            <span className="relative h-84 w-310 @max-[480px]:hidden">
              <Grille className="absolute inset-0 size-full" />
            </span>
            <span className="relative size-160 @max-[480px]:size-124">
              <Key
                label="Show the next feature"
                icon={ArrowRight}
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
      <p className={cn(text.readout, 'flex flex-wrap items-center gap-x-4 gap-y-2')}>
        <span className="text-ink">{chosen.name}</span>
        <span className="text-ink-muted">{chosen.line}</span>
        <Go href={chosen.href} size="readout">
          {chosen.href}
        </Go>
      </p>
    </div>
  );
}

/**
 * The previews' on-demand code and fonts are fetched once a visitor reaches for the console: with
 * the page, every visit would download them, and on the click, their panes would wait for them.
 */
function prefetch() {
  fetchAsyncAPI();
  fetchKaTeX();
}

let asyncapi: Promise<typeof import('@/components/asyncapi-page')> | undefined;

function fetchAsyncAPI() {
  asyncapi ??= import('@/components/asyncapi-page');
  return asyncapi;
}

export function AsyncAPIPreview(props: AsyncAPIPageProps) {
  const { AsyncAPIPage } = use(fetchAsyncAPI());
  return <AsyncAPIPage {...props} />;
}

let katex: Promise<unknown> | undefined;

/** the faces the Math preview's formulas are set in, which a browser fetches only once it draws them */
function fetchKaTeX() {
  // a face that fails to load leaves its formula in a fallback face, rather than the pane down
  katex ??= Promise.all(
    ['1em KaTeX_Main', 'italic 1em KaTeX_Math', '1em KaTeX_Size2'].map((font) =>
      document.fonts.load(font),
    ),
  ).catch(() => undefined);
  return katex;
}

/** KaTeX's faces hide their text until they arrive, so the pane waits for them */
export function MathPreview(props: ComponentProps<'div'>) {
  use(fetchKaTeX());
  return <div {...props} />;
}

export const StoryPreview = story.WithControl;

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

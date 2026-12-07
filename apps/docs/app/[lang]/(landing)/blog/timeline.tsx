'use client';
import { type ReactNode, useState } from 'react';
import Link from 'next/link';
import type { BlogPost, BlogTag } from '@/lib/blog';
import { cn } from '@/lib/cn';
import { headingBreak } from '@/lib/heading';
import { Grille } from '../ui/material';
import { Body, Hint, move, Screen } from '../ui/stage';
import { fine, heavy, text } from '../ui/story';
import type { Engraving } from './parts';
import { pose } from './pose';
import { clamp, Fader } from '../sections/hero/parts';

const millimetre = '[--mm:calc(var(--pw)*1px/260)] [--spacing:calc(var(--mm)/10)]';

/** the screen's readout line: a fact, then the next in the second tone */
const readout = cn(
  text.readout,
  'text-[length:calc(var(--mm)*6.4)] leading-[1.4] @max-[480px]:text-[length:calc(var(--mm)*8)]',
);
/** the print's two pens, drawn unscaled on the screen's stretched scale at the screen's size */
const pens = {
  fine: '[vector-effect:non-scaling-stroke] [stroke-width:calc(var(--mm)*0.7)]',
  heavy: '[vector-effect:non-scaling-stroke] [stroke-width:calc(var(--mm)*1.4)]',
};
const title = `${text.headline} text-[length:calc(var(--mm)*20)] [text-box:trim-both_cap_alphabetic]`;

interface Stop {
  url: string;
  /** where its detent lies on the fader, from 0 to 1 */
  at: number;
}

export interface Station extends Stop, Pick<BlogPost, 'title' | 'description'> {
  /** the date as the page prints it */
  date: string;
  /** the tags' names, as the page prints them */
  tags: string;
}

export interface Channel extends Stop, Pick<BlogTag, 'name'> {
  /** its posts and the dates they span, as the page prints them */
  readout: string;
  marked: Engraving['marked'];
}

/**
 * The blog's machine: a screen over the poster's fader, its cap resting on the last of `stops`.
 * Sliding it snaps to the nearest stop, and the screen, a link to the stop, shows what `children`
 * draws of it. The fader is engraved with a tick at every stop and a longer one at every year.
 */
function Machine<T extends Stop>({
  label,
  stops,
  years = [],
  valueText,
  children,
}: {
  label: string;
  stops: T[];
  years?: Engraving['years'];
  valueText: (stop: T) => string;
  children: (stop: T) => ReactNode;
}) {
  const [at, setAt] = useState(stops.length - 1);
  const [used, setUsed] = useState(false);
  const stop = stops[at];

  let ticks = '';
  for (const item of stops) ticks += `M${+(item.at * 84).toFixed(2)} 0v2.4`;
  for (const year of years) ticks += `M${+(year.at * 0.84).toFixed(2)} 0v4.4`;

  function pick(i: number) {
    setAt(i);
    setUsed(true);
  }

  return (
    <Body {...pose} radius={14} depth={60} className={millimetre} baked>
      <Screen live className="top-100 left-100 h-1080 w-2400">
        <Link
          href={stop.url}
          prefetch={false}
          className={cn(
            move.render,
            'grid content-between px-90 pt-80 pb-100 outline-none focus-visible:bg-fd-secondary',
          )}
        >
          {children(stop)}
        </Link>
      </Screen>
      <Fader
        label={label}
        value={stop.at}
        valueText={valueText(stop)}
        ticks={ticks}
        onChange={(to) => {
          let nearest = 0;
          for (let i = 1; i < stops.length; i++)
            if (Math.abs(stops[i].at - to) < Math.abs(stops[nearest].at - to)) nearest = i;
          pick(nearest);
        }}
        onStep={(by) => pick(clamp(at + by, stops.length - 1))}
        onEngage={() => {}}
        className="absolute top-1265 left-100 h-111 w-1960"
      >
        <Hint
          used={used}
          className="top-42 h-124 w-74 -translate-1/2 rounded-[calc(var(--mm)*1.6)]"
          style={{ left: `${stop.at * 100}%` }}
        />
      </Fader>
      <Grille className="absolute top-1278 left-2190 h-84 w-310" />
    </Body>
  );
}

/**
 * The blog's timeline: a stop at every post's date, and the screen prints the post's header as its
 * page does: date, title, description. The phone's frame drops the description, which can't be
 * drawn large enough there.
 */
export function Timeline({
  posts,
  years,
}: {
  /** oldest first */
  posts: Station[];
  years: Engraving['years'];
}) {
  return (
    <Machine
      label="Posts by date"
      stops={posts}
      years={years}
      valueText={(post) => `${post.title}, ${post.date}`}
    >
      {(post) => {
        const split = headingBreak(post.title);
        return (
          <>
            <span className={readout}>
              <span className="text-fd-primary">{post.date}</span>
              {post.tags && <span className="text-fd-muted-foreground"> · {post.tags}</span>}
            </span>
            <span className="grid gap-y-80">
              <span className={title}>
                <span className="block">{post.title.slice(0, split)}</span>{' '}
                <span className="block italic">{post.title.slice(split + 1)}</span>
              </span>
              {post.description && (
                <span className="line-clamp-2 text-[length:calc(var(--mm)*8)] leading-[1.45] @max-[480px]:hidden">
                  {post.description}
                </span>
              )}
            </span>
          </>
        );
      }}
    </Machine>
  );
}

/**
 * The same machine tuned by tag: one detent on its fader for each tag, and the screen shows the
 * tag's posts on the blog's timeline, as each tag's row below draws them.
 */
export function Channels({
  tags,
  scale,
}: {
  tags: Channel[];
  /** the timeline the screen draws each tag's posts on */
  scale: Omit<Engraving, 'marked'>;
}) {
  return (
    <Machine label="Tag" stops={tags} valueText={(tag) => `${tag.name}, ${tag.readout}`}>
      {(tag) => (
        <>
          <span className={readout}>{tag.readout}</span>
          <span className="grid gap-y-140">
            <span className={title}>{tag.name}</span>
            <span className="relative block h-180">
              <svg
                aria-hidden
                viewBox="0 0 100 18"
                preserveAspectRatio="none"
                className="h-90 w-full overflow-visible"
              >
                <path d={scale.line} {...fine} className={pens.fine} />
                <path d={scale.every} {...fine} className={cn(pens.fine, 'opacity-45')} />
                <path d={tag.marked} {...heavy} className={cn(pens.heavy, 'text-fd-primary')} />
              </svg>
              {scale.years.map(({ year, at }) => (
                <span
                  key={year}
                  className={cn(readout, 'absolute top-100 ps-15 text-fd-muted-foreground')}
                  style={{ left: `${at}%` }}
                >
                  {year}
                </span>
              ))}
            </span>
          </span>
        </>
      )}
    </Machine>
  );
}

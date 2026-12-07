import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { BlogAuthor, BlogPost, BlogTag } from '@/lib/blog';
import { cn } from '@/lib/cn';
import { fine, frame, heavy, plate, Plate, plateRoot, sheet, Spine, text } from '../ui/story';
import { signs } from '../ui/signs';

/** a tag's sign, from the landing's: a release is a changelog entry, a product its own row's */
const tagSigns: Record<string, ReactNode> = {
  release: signs.changelog,
  'fumadocs-mdx': signs.mdx,
  'fumadocs-openapi': signs.openapi,
};

export function tagSign(tag: BlogTag): ReactNode {
  return tagSigns[tag.slug] ?? signs.blog;
}

const link = cn(plate.ring, 'hover:underline hover:underline-offset-4');

/** the archive's sign: earlier posts stacked behind the latest */
const stacked = (
  <>
    <circle cx={32} cy={32} r={20} {...fine} />
    <circle cx={50} cy={50} r={24} {...heavy} fill="var(--paper)" />
    <circle cx={68} cy={68} r={26} fill="currentColor" />
  </>
);

export const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

/** a post's date as the blog prints it */
export function Day({ date, className }: { date: Date; className?: string }) {
  return (
    <time dateTime={date.toISOString()} className={className}>
      {day.format(date)}
    </time>
  );
}

const month = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** the months that posts, newest first, span */
export function span(posts: BlogPost[]): string {
  return `${month.format(posts[posts.length - 1].date)} to ${month.format(posts[0].date)}`;
}

/** posts on the blog's timeline, drawn in a 100 by 18 box with the line at 12 */
export interface Engraving {
  /** the line, with a tick under it where each new year starts */
  line: string;
  /** a short tick at every post's date */
  every: string;
  /** a tall tick at each post being shown */
  marked: string;
  years: { year: number; at: number }[];
}

/** `posts` among `all`, every post newest first, as the device's fader is engraved */
export function engrave(posts: BlogPost[], all: BlogPost[]): Engraving {
  const first = all[all.length - 1].date!.getTime();
  const total = all[0].date!.getTime() - first;
  const at = (time: number) => +(((time - first) / total) * 100).toFixed(2);
  let every = '';
  for (const post of all) if (post.date) every += `M${at(post.date.getTime())} 7v5`;
  let marked = '';
  for (const post of posts) if (post.date) marked += `M${at(post.date.getTime())} 0v12`;
  let line = 'M0 12H100';
  const years: Engraving['years'] = [];
  for (let y = new Date(first).getUTCFullYear() + 1; y <= all[0].date!.getUTCFullYear(); y++) {
    const x = at(Date.UTC(y, 0, 1));
    years.push({ year: y, at: x });
    line += `M${x} 12v6`;
  }
  return { line, every, marked, years };
}

/** a tag's posts on the blog's timeline, flat as the print draws it */
export function Scale({
  posts,
  all,
}: {
  posts: BlogPost[];
  /** every post, newest first */
  all: BlogPost[];
}) {
  const { line, every, marked, years } = engrave(posts, all);

  // inset by half the heavy pen, so the ticks at either end stay inside the column
  return (
    <div
      role="img"
      aria-label={`${posts.length} of ${all.length} posts, ${span(all)}`}
      className="px-[1.5px]"
    >
      <div className="relative h-10">
        <svg
          aria-hidden
          viewBox="0 0 100 18"
          preserveAspectRatio="none"
          className="h-[18px] w-full overflow-visible"
        >
          <path d={line} {...fine} vectorEffect="non-scaling-stroke" />
          <path d={every} {...fine} vectorEffect="non-scaling-stroke" className="opacity-45" />
          <path d={marked} {...heavy} vectorEffect="non-scaling-stroke" />
        </svg>
        {years.map(({ year, at }) => (
          <span
            key={year}
            aria-hidden
            className={cn(text.readout, 'absolute top-6 ps-1.5 text-ink-muted')}
            style={{ left: `${at}%` }}
          >
            {year}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Posts on the catalogue's sheet, the band running down the page's axis beside them. A post is read
 * as text, so a phone keeps one column.
 */
export function Archive({
  posts,
  under,
  emblem = stacked,
  className,
}: {
  posts: BlogPost[];
  /** the mark under the sign, naming the list */
  under: string;
  emblem?: ReactNode;
  className?: string;
}) {
  const newest = posts[0].date;
  const oldest = posts[posts.length - 1].date;

  return (
    <section id="posts" aria-label="Posts" className={cn(frame, className)}>
      <ul
        className={cn(
          'grid gap-x-6 sm:grid-cols-2 md:grid-cols-3',
          sheet,
          '[--row-gap:2rem] md:[--row-gap:3rem] xl:[--row-gap:3.5rem]',
        )}
      >
        {/* two posts either side of it, three tracks each */}
        <Spine
          id="posts"
          rows={Math.ceil(posts.length / 4) * 3}
          marks={{
            under,
            sides: [oldest ? month.format(oldest) : '', newest ? month.format(newest) : ''],
          }}
          emblem={emblem}
        />
        {posts.map((post) => (
          <Entry key={post.url} post={post} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Three tracks shared with its row (a subgrid) keep a row's dates, titles and descriptions on one
 * line each. The date is the one readout; the title leads in the prose, its description supports it
 * at the small size.
 */
export function Entry({ post }: { post: BlogPost }) {
  return (
    <li className="row-span-3 grid grid-rows-subgrid pb-(--row-gap)">
      {post.date ? (
        <Day date={post.date} className={cn(text.readout, 'pb-3 text-ink-muted')} />
      ) : (
        <span />
      )}
      <Link
        href={post.url}
        prefetch={false}
        className={cn(text.prose, link, 'self-start [text-box:trim-both_cap_alphabetic]')}
      >
        {post.title}
      </Link>
      <p className={cn(text.small, 'pt-3 text-pretty')}>{post.description}</p>
    </li>
  );
}

/**
 * The post's date and tags in one readout line, as the machine's screen prints them over the title:
 * each tag a plate at the readout's size, as a link inside a caption is.
 */
export function Dateline({ post }: { post: BlogPost }) {
  return (
    <p className={cn(text.readout, 'flex flex-wrap items-center gap-x-3 gap-y-2')}>
      {post.date && <Day date={post.date} className="text-ink-muted" />}
      {post.tags.map((tag) => (
        <Link
          key={tag.slug}
          href={tag.url}
          prefetch={false}
          className={cn(plateRoot('readout'), plate.ring)}
        >
          <Plate tone="ink" size="readout">
            {tag.name}
          </Plate>
        </Link>
      ))}
    </p>
  );
}

/** each author's portrait beside their name */
export function Byline({ authors }: { authors: BlogAuthor[] }) {
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-3">
      {authors.map((author) => (
        <li key={author.name} className={cn(text.small, 'flex items-center gap-2.5')}>
          {author.image && (
            <Image
              src={author.image}
              alt=""
              width={24}
              height={24}
              className="size-6 rounded-full grayscale"
            />
          )}
          {author.url ? (
            <a href={author.url} className={link}>
              {author.name}
            </a>
          ) : (
            author.name
          )}
        </li>
      ))}
    </ul>
  );
}

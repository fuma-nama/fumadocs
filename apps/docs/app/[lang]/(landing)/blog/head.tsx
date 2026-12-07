import type { ReactNode } from 'react';
import type { BlogPost } from '@/lib/blog';
import { cn } from '@/lib/cn';
import { Band, frame, Go, Heading, type Metric, Metrics, rule, text } from '../ui/story';
import { Command } from '../ui/command';
import { signs } from '../ui/signs';
import { Stage } from '../ui/stage';

// without the scheme, so the plate fits a 320 px phone; feed readers take the bare address
const feed = 'fumadocs.dev/blog/rss.xml';

/**
 * The head of the blog's indexes: the print centred beside the machine from `md`. On a phone the
 * machine follows the heading, so the list below is a screen away.
 */
export function Head({
  title,
  description,
  posts,
  metrics,
  children,
}: {
  title: string;
  /** left out where it would repeat the title */
  description?: string;
  /** every post, newest first */
  posts: BlogPost[];
  metrics: Metric[];
  /** the machine */
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        frame,
        'grid gap-y-8 pt-8 md:grid-cols-2 md:items-center md:gap-x-8 lg:gap-x-12 xl:gap-x-16',
      )}
    >
      <div className="grid content-start gap-y-10 max-md:contents">
        <div className="grid content-start gap-y-6">
          <Heading level={1} small title={title} />
          {description && <p className={cn(text.prose, 'max-w-[36em]')}>{description}</p>}
        </div>
        <Band emblem={signs.blog} className="max-md:order-3">
          <Metrics metrics={metrics} className="self-center" />
        </Band>
        <div className={cn(rule, 'flex flex-wrap gap-4 pt-4 max-md:order-4')}>
          <Go href={posts[0].url}>Read the latest post</Go>
          <Command command={feed} tone="ink" />
        </div>
      </div>
      <Stage set="blog" className="max-md:order-2 sm:max-md:max-w-[30rem]">
        {children}
      </Stage>
    </section>
  );
}

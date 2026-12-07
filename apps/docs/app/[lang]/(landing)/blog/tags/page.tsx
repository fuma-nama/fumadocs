import { blogAuthors, blogLoader } from '@/lib/source';
import { type BlogPost, getPosts, getTagPosts, getTags } from '@/lib/blog';
import { cn } from '@/lib/cn';
import { createMetadata } from '@/lib/metadata';
import { frame, Go, rule, text } from '../../ui/story';
import { Head } from '../head';
import { engrave, Entry, span, tagSign } from '../parts';
import { type Channel, Channels } from '../timeline';

const title = 'All Tags';
const description = 'The posts of the Fumadocs Blog, grouped by topic.';

export const metadata = createMetadata({ title, description });

export default function Page() {
  const posts = getPosts(blogLoader.getPages(), blogAuthors);
  const tags = getTags(posts);
  const { line, every, years } = engrave([], posts);

  // a detent per tag on the fader, the most posted last, where the cap rests
  const channels: Channel[] = new Array(tags.length);
  const tagged: BlogPost[][] = new Array(tags.length);
  for (let i = 0; i < tags.length; i++) {
    const tag = tags[i];
    tagged[i] = getTagPosts(posts, tag.slug)?.posts ?? [];
    const at = tags.length > 1 ? (tags.length - 1 - i) / (tags.length - 1) : 0;
    channels[tags.length - 1 - i] = {
      url: tag.url,
      name: tag.name,
      readout: span(tagged[i]),
      marked: engrave(tagged[i], posts).marked,
      at,
    };
  }

  return (
    <div className="pb-(--section)">
      <Head
        title={title}
        posts={posts}
        metrics={[
          { value: tags.length, label: 'tags', href: `#${tags[0].slug}` },
          { value: posts.length, label: 'posts', href: '/blog#posts' },
        ]}
      >
        <Channels tags={channels} scale={{ line, every, years }} />
      </Head>
      {tags.map((tag, i) => (
        <section key={tag.slug} id={tag.slug} className={cn(frame, 'pt-16 xl:pt-24')}>
          {/* from `xl`, the tag in a column ending half a band short of the page's axis, its
              latest posts beside it. Narrower, the tag heads its posts, so no column runs empty. */}
          <div
            className={cn(
              rule,
              'grid gap-y-8 pt-8 xl:grid-cols-[calc(50%-8rem)_minmax(0,1fr)] xl:grid-rows-[auto_1fr] xl:gap-x-16',
            )}
          >
            {/* the sign beside the name, over it from `xl` */}
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-3 xl:grid-cols-1 xl:justify-items-start xl:gap-y-6">
              <svg
                aria-hidden
                viewBox="0 0 104 104"
                className="row-span-2 size-12 overflow-visible xl:row-span-1 xl:size-14"
              >
                {tagSign(tag)}
              </svg>
              <h2 className={cn(text.headline, 'text-[28px] [text-box:trim-both_cap_alphabetic]')}>
                {tag.name}
              </h2>
              <p className={cn(text.readout, 'text-ink-muted')}>{span(tagged[i])}</p>
            </div>
            <ul className="-mb-(--row-gap) grid gap-x-6 [--row-gap:2rem] sm:grid-cols-2 md:[--row-gap:2.5rem] xl:col-start-2 xl:row-span-2 xl:row-start-1">
              {tagged[i].slice(0, 4).map((post) => (
                <Entry key={post.url} post={post} />
              ))}
            </ul>
            {/* every tag, so each section ends on its page, however few posts it has */}
            <Go tone="ink" href={tag.url} className="self-start justify-self-start">
              See all posts
            </Go>
          </div>
        </section>
      ))}
    </div>
  );
}

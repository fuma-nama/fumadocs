import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AnchorProvider } from 'fumadocs-core/toc';
import { blogAuthors, blogLoader } from '@/lib/source';
import { type BlogPost, findPost, getPosts } from '@/lib/blog';
import { cn } from '@/lib/cn';
import { createMetadata } from '@/lib/metadata';
import { getMDXComponents } from '@/components/mdx';
import { Chevrons, frame, Heading, plate, text } from '../../ui/story';
import { Byline, Dateline, Day, Scale } from '../parts';
import { Contents } from '../contents';

export default async function Page(props: PageProps<'/[lang]/blog/[slug]'>) {
  const params = await props.params;
  const page = blogLoader.getPage([params.slug]);
  const posts = getPosts(blogLoader.getPages(), blogAuthors);
  const found = page && findPost(posts, page.url);
  if (!page || !found) notFound();

  const { post, newer, older } = found;
  const { body: Mdx, toc } = await page.data.load();
  // the reader steers by the sections; their subsections are ticks on the orbit
  const sections = toc.filter((item) => item.depth === 2);

  return (
    <AnchorProvider toc={sections} single>
      {/* from `xl` the post is centred on the page as the docs' content is, its sections' orbit
          after it, where the docs keep their table of contents; its header is what the blog's
          machine shows of it, with its authors under */}
      <article
        className={cn(
          frame,
          'grid grid-cols-[min(100%,38rem)] justify-center gap-y-16 pt-12 pb-(--section) xl:grid-cols-[minmax(0,1fr)_38rem_minmax(0,1fr)] xl:gap-x-12 xl:pt-20',
        )}
      >
        <header className="grid gap-y-8 xl:col-start-2">
          <Dateline post={post} />
          <Heading level={1} title={post.title} />
          {post.description && <p className={text.prose}>{post.description}</p>}
          <Byline authors={post.authors} />
        </header>
        {sections.length > 0 && <Contents toc={toc} />}
        <div
          className={cn(
            'prose col-start-1 row-start-2 min-w-0 xl:col-start-2',
            // a heading reached from the bar lands clear of it
            sections.length > 0 && 'max-xl:pt-18 max-xl:[&_:is(h2,h3,h4)]:scroll-mt-34',
          )}
        >
          <Mdx components={getMDXComponents()} />
        </div>
        {(newer || older) && (
          // the post's place on the blog's timeline, the older post on its left and the newer on its
          // right, as the machine's fader runs
          <nav aria-label="More posts" className="grid gap-y-8 xl:col-start-2">
            <Scale posts={[post]} all={posts} />
            <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2">
              {older && <Neighbour post={older} />}
              {newer && <Neighbour post={newer} newer />}
            </div>
          </nav>
        )}
      </article>
    </AnchorProvider>
  );
}

function Neighbour({ post, newer = false }: { post: BlogPost; newer?: boolean }) {
  return (
    <Link
      href={post.url}
      prefetch={false}
      className={cn(
        'group/post grid content-start gap-y-3',
        plate.ring,
        newer && 'sm:col-start-2 sm:justify-items-end sm:text-end',
      )}
    >
      <span
        className={cn(
          text.readout,
          'flex items-center gap-x-2.5 text-ink-muted',
          newer && 'sm:flex-row-reverse',
        )}
      >
        <Chevrons className={cn(!newer && '-scale-x-100')} />
        <span className="text-ink">{newer ? 'Newer' : 'Older'}</span>
        {post.date && <Day date={post.date} />}
      </span>
      <span
        className={cn(
          text.prose,
          'text-balance group-hover/post:underline group-hover/post:underline-offset-4',
        )}
      >
        {post.title}
      </span>
      {post.description && (
        <span className={cn(text.small, 'text-pretty')}>{post.description}</span>
      )}
    </Link>
  );
}

export async function generateMetadata(props: PageProps<'/[lang]/blog/[slug]'>): Promise<Metadata> {
  const params = await props.params;
  const page = blogLoader.getPage([params.slug]);

  if (!page) notFound();

  const { ogImage } = page.data;
  return createMetadata({
    title: page.data.title,
    description: page.data.description ?? 'The library for building documentation sites',
    ...(ogImage && { openGraph: { images: ogImage }, twitter: { images: ogImage } }),
  });
}

export function generateStaticParams(): { slug: string }[] {
  return blogLoader.getPages().map((page) => ({
    slug: page.slugs[0],
  }));
}

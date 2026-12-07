import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { blogAuthors, blogLoader } from '@/lib/source';
import { type BlogTag, getPosts, getTagPosts, getTags } from '@/lib/blog';
import { cn } from '@/lib/cn';
import { createMetadata } from '@/lib/metadata';
import { frame, Go, Heading } from '../../../ui/story';
import { Archive, Scale, tagSign } from '../../parts';

export default async function Page(props: PageProps<'/[lang]/blog/tags/[tag]'>) {
  const params = await props.params;
  const posts = getPosts(blogLoader.getPages(), blogAuthors);
  const result = getTagPosts(posts, params.tag);
  if (!result) notFound();

  return (
    <div className="pb-(--section)">
      <section className={cn(frame, 'grid gap-y-8 pt-8')}>
        <Heading level={1} small title={name(result.tag)} />
        <Go tone="ink" href="/blog/tags" className="justify-self-start">
          See all tags
        </Go>
        <Scale posts={result.posts} all={posts} />
      </section>
      <Archive
        posts={result.posts}
        under={result.tag.name}
        emblem={tagSign(result.tag)}
        className="pt-16 xl:pt-20"
      />
    </div>
  );
}

export async function generateMetadata(
  props: PageProps<'/[lang]/blog/tags/[tag]'>,
): Promise<Metadata> {
  const params = await props.params;
  const result = getTagPosts(getPosts(blogLoader.getPages()), params.tag);
  if (!result) notFound();

  return createMetadata({
    title: name(result.tag),
    description: `Posts tagged ${result.tag.name} on Fumadocs Blog`,
  });
}

/** the page's name: a tag that names a kind of post names its posts */
function name(tag: BlogTag): string {
  return tag.slug === 'release' ? 'All Releases' : `All ${tag.name} Posts`;
}

export function generateStaticParams(): { tag: string }[] {
  return getTags(getPosts(blogLoader.getPages())).map((tag) => ({ tag: tag.slug }));
}

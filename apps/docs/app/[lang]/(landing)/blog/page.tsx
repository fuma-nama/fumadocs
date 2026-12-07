import { blogAuthors, blogLoader } from '@/lib/source';
import { getPosts, getTags } from '@/lib/blog';
import { createMetadata } from '@/lib/metadata';
import { Head } from './head';
import { Archive, day, engrave } from './parts';
import { type Station, Timeline } from './timeline';

const description = 'Release announcements and design notes from Fumadocs.';

export const metadata = createMetadata({
  title: 'Blog',
  description,
});

export default function Page() {
  const posts = getPosts(blogLoader.getPages(), blogAuthors);
  const [latest, ...earlier] = posts;
  const tags = getTags(posts);

  // the timeline, oldest first, each post at its date between the first and the latest
  const first = posts[posts.length - 1].date!.getTime();
  const span = latest.date!.getTime() - first;
  const stations: Station[] = [];
  for (let i = posts.length - 1; i >= 0; i--) {
    const { url, title, description, date, tags } = posts[i];
    if (!date) continue;
    const at = (date.getTime() - first) / span;
    stations.push({
      url,
      title,
      description,
      date: day.format(date),
      tags: tags.map((tag) => tag.name).join(', '),
      at,
    });
  }

  return (
    <div className="pb-(--section)">
      <Head
        title="Fumadocs Blog"
        description={description}
        posts={posts}
        metrics={[
          { value: posts.length, label: 'posts', href: '#posts' },
          { value: tags.length, label: 'tags', href: '/blog/tags' },
        ]}
      >
        <Timeline posts={stations} years={engrave([], posts).years} />
      </Head>
      <Archive posts={earlier} under="earlier posts" className="pt-12 xl:pt-(--section)" />
    </div>
  );
}

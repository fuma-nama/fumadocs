import type { MetadataRoute } from 'next';
import { baseUrl } from '@/lib/metadata';
import { source } from '@/lib/source';

export const revalidate = false;

export default function sitemap(): MetadataRoute.Sitemap {
  const url = (path: string): string => new URL(path, baseUrl).toString();
  const items: MetadataRoute.Sitemap = [
    {
      url: url('/'),
      changeFrequency: 'monthly',
      priority: 1,
    },
    {
      url: url('/showcase'),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
  ];

  for (const page of source.getPages()) {
    if (page.type !== 'docs') continue;
    items.push({
      url: url(page.url),
      lastModified: page.data.lastModified,
      changeFrequency: 'weekly',
      priority: 0.5,
    });
  }

  return items;
}

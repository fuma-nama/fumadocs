import type { Metadata } from 'next';
import { asMarkdown } from 'fumadocs-core/server';
import { createMetadata } from '@/lib/metadata';
import { Hero } from './sections/hero';
import { Details } from './sections/details';
import { Write } from './sections/write';
import { Generate } from './sections/generate';
import { Agents } from './sections/agents';
import { Layers } from './sections/layers';
import { Features } from './sections/features';
import { Stack } from './sections/stack';
import { Proof } from './sections/proof';
import { Start } from './sections/start';
import { Colophon } from './sections/colophon';
import { summary } from './content';

export const metadata: Metadata = createMetadata({
  description: summary,
  alternates: {
    types: { 'text/markdown': '/index.md' },
  },
});

export default function Page() {
  // in the order a first-time visitor asks about them
  const sections = (
    <>
      <Hero />
      <Details />
      <Write />
      <Generate />
      <Agents />
      <Layers />
      <Features />
      <Stack />
      <Proof />
      <Start />
      <Colophon />
    </>
  );

  if (asMarkdown()) return sections;
  return <div className="pb-(--section)">{sections}</div>;
}

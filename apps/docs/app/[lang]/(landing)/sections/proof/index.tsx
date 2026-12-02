import Link from 'next/link';
import { asMarkdown } from 'fumadocs-core/server';
import { cn } from '@/lib/cn';
import { fetchContributors } from '@/lib/get-contributors';
import { owner, repo } from '@/lib/github';
import { arrange, showcases, vercel } from '@/lib/showcases';
import { row, url } from '../../markdown';
import { fine, heavy, type Metric, Section, text } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { copy, quotes } from '../../content';
import { Machine, type Site } from './machine';
import { pose } from './pose';

const { title, body } = copy.proof;

export const emblem = (
  <>
    <circle cx={66} cy={36} r={28} {...fine} />
    <circle cx={52} cy={52} r={28} {...heavy} fill="var(--paper)" />
    <circle cx={38} cy={68} r={28} fill="currentColor" />
  </>
);

const sites: Site[] = arrange(showcases).featured;

export async function Proof() {
  if (asMarkdown()) {
    const list: string[] = [];
    for (const site of sites) list.push(`- [${site.name}](${site.url}): ${site.kind}`);
    const said: string[] = [];
    for (const quote of quotes) said.push(`> ${quote.message}\n>\n> ${quote.name}, ${quote.role}`);
    return row(
      copy.proof,
      list.join('\n'),
      said.join('\n\n'),
      `[See every site in the showcase](${url('/showcase')}).`,
    );
  }

  const metrics: Metric[] = [
    { value: showcases.length + vercel.length, label: 'showcased sites', href: '/showcase' },
  ];
  // counted at build time, revalidated daily; the band does without it when GitHub can't answer
  const contributors = await fetchContributors(owner, repo).catch(() => undefined);
  if (contributors)
    metrics.push({
      value: contributors.length,
      label: 'contributors',
      href: `https://github.com/${owner}/${repo}/graphs/contributors`,
    });

  return (
    <Section
      id="proof"
      layout="panorama"
      title={title}
      body={body}
      metrics={metrics}
      emblem={emblem}
      marks={{ under: 'featured', sides: [sites[0].name, sites[sites.length - 1].name] }}
      closure={
        <Link
          href="/showcase"
          prefetch={false}
          className="hover:underline hover:underline-offset-4"
        >
          /showcase
        </Link>
      }
    >
      <Stage set="proof">
        <Machine wide={pose.wide} tall={pose.tall} sites={sites} />
      </Stage>
      <div className="mt-12 grid gap-y-10 md:grid-cols-3 md:gap-x-(--col-gap) xl:mt-14">
        {quotes.map((quote) => (
          <figure
            key={quote.handle}
            className="grid grid-rows-[1fr_auto] gap-y-6 border-t-(length:--rule) border-ink pt-5"
          >
            <blockquote
              className={cn(text.prose, 'max-w-[30em] [text-box:trim-start_cap_alphabetic]')}
            >
              {/* the opening mark hangs in the margin, so the words line up under the rule */}
              <p className="-indent-[0.37em]">&ldquo;{quote.message}&rdquo;</p>
            </blockquote>
            <figcaption className={cn(text.readout, 'grid justify-items-start gap-y-1')}>
              <a
                href={`https://github.com/${quote.handle}`}
                target="_blank"
                rel="noreferrer noopener"
                className="hover:underline hover:underline-offset-4"
              >
                {quote.name}
              </a>
              <span className="text-ink-muted">{quote.role}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </Section>
  );
}

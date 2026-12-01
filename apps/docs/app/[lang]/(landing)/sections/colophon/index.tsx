import { asMarkdown } from 'fumadocs-core/server';
import core from 'fumadocs-core/package.json';
import { cn } from '@/lib/cn';
import { fetchContributors } from '@/lib/get-contributors';
import { owner, repo } from '@/lib/github';
import { block } from '../../markdown';
import { frame, Perforation, text } from '../../ui/story';
import { Marquee } from './marquee';

export async function Colophon() {
  const contributors = await fetchContributors(owner, repo).catch(() => []);
  const names: string[] = [];
  for (const contributor of contributors) names.push(contributor.login);
  const graph = `https://github.com/${owner}/${repo}/graphs/contributors`;

  if (asMarkdown()) {
    const credits = names.length > 0 ? `[${names.length} contributors](${graph})` : '';
    return block`
      By ${core.author}.

      ${credits}
    `;
  }

  return (
    <section id="colophon" aria-label="Colophon" className={cn(frame, 'pt-24 xl:pt-32')}>
      {names.length > 0 && (
        <div className="grid gap-y-4">
          <Perforation />
          <Marquee names={names} href={graph} label={`${names.length} contributors on GitHub`} />
          <Perforation />
        </div>
      )}
      {/* a column as wide as the headings' */}
      <div className="mt-16 grid justify-items-center gap-y-6 text-center lg:mt-20 lg:grid-cols-[1fr_minmax(0,520px)_1fr] lg:items-baseline-last">
        <p className="grid w-full justify-items-center gap-y-3 lg:col-start-2 lg:row-start-1">
          <span className={cn(text.readout, 'text-ink-muted')}>by</span>
          <span className="@container block w-full max-w-[520px]">
            <span
              className={cn(
                text.headline,
                'block text-[calc(100cqi/10)] [text-box:trim-both_cap_alphabetic]',
              )}
            >
              {core.author}
            </span>
          </span>
        </p>
        <div className={cn(text.readout, 'flex gap-x-6 text-ink-muted lg:contents')}>
          <p className="lg:col-start-1 lg:row-start-1 lg:justify-self-start">
            {core.license} license
          </p>
          <p className="lg:col-start-3 lg:row-start-1 lg:justify-self-end">
            {core.name} {core.version}
          </p>
        </div>
      </div>
    </section>
  );
}

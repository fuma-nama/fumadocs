import { asMarkdown } from 'fumadocs-core/server';
import { source } from '@/lib/source';
import { i18n } from '@/lib/i18n';
import { row } from '../../markdown';
import { fine, heavy, Section } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { copy } from '../../content';
import { pose } from './pose';
import { SearchDevice, SearchKey } from './search';

const { title, body } = copy.details;

// the pages under `headless/search`, besides its index
let engines = 0;
for (const page of source.getPages(i18n.defaultLanguage))
  if (page.slugs[0] === 'headless' && page.slugs[1] === 'search' && page.slugs.length === 3)
    engines++;

export function Details() {
  if (asMarkdown()) return row(copy.details);

  return (
    <Section
      id="details"
      title={title}
      body={body}
      metrics={[{ value: engines, label: 'search engines', href: '/docs/headless/search' }]}
      emblem={
        <>
          <defs>
            <mask id="emblem-details-bite">
              <rect width={104} height={104} fill="white" />
              <rect x={60} y={62} width={44} height={42} fill="black" />
            </mask>
            <clipPath id="emblem-details-piece">
              <circle cx={58} cy={58} r={34} />
            </clipPath>
          </defs>
          <circle cx={36} cy={36} r={30} {...fine} />
          <circle cx={58} cy={58} r={34} fill="currentColor" mask="url(#emblem-details-bite)" />
          <g transform="translate(8 8)">
            <rect
              x={60}
              y={62}
              width={44}
              height={42}
              fill="currentColor"
              clipPath="url(#emblem-details-piece)"
            />
            <path d="M66 72H82" {...heavy} stroke="var(--paper)" />
          </g>
        </>
      }
      marks={{ under: 'hide prefix', sides: ['always', 'never'] }}
      closure={<SearchKey />}
    >
      <Stage set="details">
        <SearchDevice wide={pose.wide} tall={pose.tall} />
      </Stage>
    </Section>
  );
}

import { useId } from 'react';
import { asMarkdown } from 'fumadocs-core/server';
import ui from 'fumadocs-ui/package.json';
import { row, shell } from '../../markdown';
import { cn } from '@/lib/cn';
import { fine, heavy, Section, text } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { copy } from '../../content';
import { Command } from '../../ui/command';
import { pose } from './pose';
import { Stack } from './stack';

const { title, body } = copy.layers;

let layouts = 0;
let components = 0;
for (const entry of Object.keys(ui.exports)) {
  if (entry.startsWith('./components/')) components++;
  else if (/^\.\/layouts\/(?!shared$)[^/]+$/.test(entry)) layouts++;
}

const customize = 'npx @fumadocs/cli customize';

/** the stage's plates top to bottom, drawn flat a step back each as the stage explodes them */
const plates = [
  { name: 'UI', holds: 'layouts and components', pen: { ...heavy, fill: 'currentColor' } },
  { name: 'Core', holds: 'page tree, search and i18n', pen: heavy },
  { name: 'Content', holds: 'Markdown files or a CMS', pen: fine },
];

function Legend() {
  return (
    <dl className="grid grid-cols-[auto_auto_1fr] items-center gap-x-4">
      {plates.map((plate, i) => (
        <div key={plate.name} className="col-span-3 grid h-5 grid-cols-subgrid items-center">
          <svg aria-hidden viewBox="0 0 78 20" className="h-5 w-[78px] overflow-visible">
            <path d={`M${26 - i * 6} 4h48l-9 12h-48Z`} {...plate.pen} />
          </svg>
          <dt className={text.readout}>{plate.name}</dt>
          <dd className={cn(text.readout, 'text-ink-muted')}>{plate.holds}</dd>
        </div>
      ))}
    </dl>
  );
}

/** the row's sign, also the hero's for customizing: a whole cut open at one layer */
export function Emblem() {
  const id = useId();
  return (
    <>
      <defs>
        <clipPath id={id}>
          <circle cx={44} cy={52} r={36} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`} fill="currentColor">
        <rect width={104} height={38} />
        <rect y={66} width={104} height={40} />
      </g>
      <path d="M8.7 42H79.3M8.7 62H79.3" {...fine} />
      <path d="M28.5 42H95.5A36 36 0 0 1 95.5 62H28.5A36 36 0 0 1 28.5 42Z" {...heavy} />
    </>
  );
}

export function Layers() {
  if (asMarkdown()) {
    const lines: string[] = [];
    for (const plate of plates) lines.push(`- ${plate.name}: ${plate.holds}`);
    return row(copy.layers, lines.join('\n'), shell(customize));
  }

  return (
    <Section
      id="layers"
      title={title}
      body={body}
      legend={<Legend />}
      metrics={[
        { value: layouts, label: 'layouts', href: '/docs/ui/layouts' },
        { value: components, label: 'UI components', href: '/docs/ui/components' },
      ]}
      emblem={<Emblem />}
      marks={{ under: 'customize', sides: ['docs', 'notebook'] }}
      closure={<Command command={customize} />}
    >
      <Stage set="layers">
        <Stack wide={pose.wide} tall={pose.tall} />
      </Stage>
    </Section>
  );
}

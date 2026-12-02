import { asMarkdown } from 'fumadocs-core/server';
import ui from 'fumadocs-ui/package.json';
import { row, shell } from '../../markdown';
import { fine, heavy, Section } from '../../ui/story';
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

export function Layers() {
  if (asMarkdown()) return row(copy.layers, shell(customize));

  return (
    <Section
      id="layers"
      title={title}
      body={body}
      metrics={[
        { value: layouts, label: 'layouts', href: '/docs/ui/layouts' },
        { value: components, label: 'UI components', href: '/docs/ui/components' },
      ]}
      emblem={
        <>
          <defs>
            <clipPath id="emblem-layers-whole">
              <circle cx={44} cy={52} r={36} />
            </clipPath>
          </defs>
          <g clipPath="url(#emblem-layers-whole)" fill="currentColor">
            <rect width={104} height={38} />
            <rect y={66} width={104} height={40} />
          </g>
          <path d="M8.7 42H79.3M8.7 62H79.3" {...fine} />
          <path d="M28.5 42H95.5A36 36 0 0 1 95.5 62H28.5A36 36 0 0 1 28.5 42Z" {...heavy} />
        </>
      }
      marks={{ under: 'customize', sides: ['docs', 'notebook'] }}
      closure={
        <p>
          <Command command={customize} />
        </p>
      }
    >
      <Stage set="layers">
        <Stack wide={pose.wide} tall={pose.tall} />
      </Stage>
    </Section>
  );
}

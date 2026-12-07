import { useId } from 'react';
import { asMarkdown } from 'fumadocs-core/server';
import ui from 'fumadocs-ui/package.json';
import { row, shell } from '../../markdown';
import { cn } from '@/lib/cn';
import { fine, heavy, Section, text } from '../../ui/story';
import { copy } from '../../content';
import { Command } from '../../ui/command';
import type { Part } from './parts';
import { Stack } from './stack';

const { title, body } = copy.layers;

let layouts = 0;
let components = 0;
for (const entry of Object.keys(ui.exports)) {
  if (entry.startsWith('./components/')) components++;
  else if (/^\.\/layouts\/(?!shared$)[^/]+$/.test(entry)) layouts++;
}

const customize = 'npx @fumadocs/cli customize';

// The cards' marks: Sanity's and Notion's from Simple Icons (CC0), and Fumadocs' own disc with the
// half its gradient fills, as a ring and a segment so it prints in one ink.
const sources: Part[] = [
  {
    name: 'Fumadocs MDX',
    mark: 'M12 1a11 11 0 1 1 0 22a11 11 0 1 1 0-22ZM12 2.6a9.4 9.4 0 1 0 0 18.8a9.4 9.4 0 1 0 0-18.8ZM18.32 7.1A8 8 0 0 1 7.1 18.32Z',
  },
  {
    name: 'Sanity',
    mark: 'm23.327 15.205-.893-1.555-4.321 2.632 4.799-6.11.726-.426-.179-.27.33-.421-1.515-1.261-.693.883-13.992 8.186 5.173-6.221 9.636-5.282-.915-1.769-5.248 2.876 2.584-3.106-1.481-1.305-5.816 6.994-5.777 3.168 4.423-5.847 2.771-1.442-.88-1.789-8.075 4.203L6.186 4.43 4.648 3.198 0 9.349l.072.058.868 1.768 5.153-2.683-4.696 6.207.77.617.458.885 5.425-2.974-5.974 7.185 1.481 1.304.297-.358 14.411-8.459-4.785 6.094.078.065-.007.005.992 1.726 6.364-3.877-2.451 3.954 1.642 1.077L24 15.648z',
  },
  {
    name: 'Notion',
    mark: 'M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z',
  },
];

/**
 * The search the docs ship with first, then the hosted ones. Algolia's mark is from Simple Icons
 * (CC0); Orama's and Mixedbread's are traced from the logos on their own sites.
 */
const engines: Part[] = [
  {
    name: 'Orama',
    mark: 'M10.41 0l3.21 0l0.18 0.21l0.95 0.11l1.77 0.56l2.54 1.41l2.08 1.98l0.81 1.17l0.57 1.2l0.35 1.72l-0.07 2.51l-0.53 1.69l-0.88 1.49l-1.7 1.69l-1.48 0.85l-1.87 0.56l-1.94 0.07l-1.76 -0.31l-1.91 -0.89l-1.91 -1.69l-0.6 -0.85l-0.77 -1.66l-0.36 -1.51l0 -1.98l0.29 -1.34l0.6 -1.27l1.76 -0.85l1.38 -0.28l1.44 -0.04l1.63 0.36l-1.98 1.02l-0.85 0.92l-0.6 1.23l0 2.4l0.57 1.24l0.85 0.95l1.76 0.88l1.94 0.04l1.56 -0.64l1.16 -1.16l0.56 -1.13l0.11 -0.57l0.07 -1.05l-0.18 -1.13l-0.56 -1.1l-0.74 -0.85l-1.02 -0.84l-1.49 -0.85l-2.5 -0.63l-2.12 0.03l-1.31 0.28l-2.29 1.17l-1.45 1.3l-0.7 1.03l-0.71 1.16l-0.56 1.87l0 3l0.53 1.77l0.84 1.55l0.88 1.06l1.17 0.99l1.66 0.91l2.05 0.57l2.25 0l2.23 -0.6l1.83 -1.09l1.06 -1.1l0.95 -0.35l1.98 -1.41l1.7 -2.19l0.7 -1.98l0.32 -0.39l0.07 1.63l-0.28 1.9l-0.81 2.33l-1.17 1.98l-0.74 0.92l-1.55 1.44l-2.16 1.38l-2.4 0.85l-1.16 0.14l-0.25 0.21l-2.82 0l-0.25 -0.21l-1.16 -0.14l-1.73 -0.57l-2.51 -1.37l-1.87 -1.73l-1.62 -2.26l-0.85 -1.98l-0.39 -1.94l-0.21 -0.25l0 -3.17l0.21 -0.18l0.14 -1.09l0.85 -2.4l1.62 -2.44l2.05 -1.94l2.47 -1.41l1.91 -0.6l0.95 -0.11z',
  },
  {
    name: 'Algolia',
    mark: 'M12 0C5.445 0 .103 5.285.01 11.817c-.097 6.634 5.285 12.131 11.92 12.17a11.91 11.91 0 0 0 5.775-1.443.281.281 0 0 0 .052-.457l-1.122-.994a.79.79 0 0 0-.833-.14 9.693 9.693 0 0 1-3.923.77c-5.36-.067-9.692-4.527-9.607-9.888.084-5.293 4.417-9.573 9.73-9.573h9.73v17.296l-5.522-4.907a.407.407 0 0 0-.596.063 4.52 4.52 0 0 1-3.934 1.793 4.538 4.538 0 0 1-4.192-4.168 4.53 4.53 0 0 1 4.512-4.872 4.532 4.532 0 0 1 4.509 4.126c.018.205.11.397.265.533l1.438 1.275a.28.28 0 0 0 .462-.158 6.82 6.82 0 0 0 .099-1.725c-.232-3.376-2.966-6.092-6.345-6.3-3.873-.24-7.11 2.79-7.214 6.588-.1 3.7 2.933 6.892 6.634 6.974a6.75 6.75 0 0 0 4.136-1.294l7.212 6.394a.48.48 0 0 0 .797-.36V.456A.456.456 0 0 0 23.54 0Z',
  },
  {
    name: 'Mixedbread',
    mark: 'M6.91 5.525l0.79 0.09l0.47 0.29l0.31 0.33l0.34 0.69l0.16 1.47l0.14 0.36l0.48 0.59l0.59 0.36l0.43 0.12l1.26 0.14l1.36 -0.09l0.64 -0.17l0.57 -0.29l0.38 -0.35l0.31 -0.62l0.16 -1.5l0.34 -0.69l0.49 -0.45l0.48 -0.21l0.69 -0.07l0.5 0.12l0.69 0.5l0.28 0.49l0.12 0.88l-0.17 0.65l-0.47 0.59l-0.52 0.31l-0.67 0.14l-0.74 -0.02l-0.61 0.16l-0.38 0.22l-0.41 0.33l-0.38 0.55l-0.24 0.71l0.03 1.14l-0.07 0.48l-0.24 0.61l-0.29 0.41l-0.52 0.42l-0.59 0.24l-0.76 0.05l-0.64 -0.14l-0.72 -0.45l-0.33 -0.38l-0.21 -0.41l-0.17 -0.62l-0.05 -1.49l-0.19 -0.55l-0.28 -0.45l-0.57 -0.5l-0.67 -0.29l-1.07 -0.04l-0.64 -0.15l-0.45 -0.26l-0.33 -0.35l-0.19 -0.36l-0.12 -0.52l0 -0.45l0.31 -0.81l0.54 -0.5zM16.99 9.685l0.59 0.04l0.55 0.19l0.52 0.34l0.38 0.42l0.34 0.81l0.07 1.55l0.12 0.57l0.21 0.42l0.43 0.48l0.88 0.43l1.4 0.14l0.45 0.12l0.4 0.24l0.29 0.31l0.36 0.8l-0.03 0.81l-0.19 0.45l-0.28 0.36l-0.57 0.38l-0.57 0.14l-0.55 -0.02l-0.55 -0.22l-0.31 -0.23l-0.35 -0.45l-0.19 -0.46l-0.07 -1.07l-0.29 -0.9l-0.5 -0.55l-0.78 -0.35l-0.86 -0.12l-1.28 0l-1.14 0.14l-0.57 0.26l-0.48 0.43l-0.26 0.43l-0.16 0.5l-0.12 1.28l-0.34 0.67l-0.38 0.35l-0.52 0.24l-0.9 0.07l-0.69 -0.24l-0.64 -0.64l-0.24 -0.57l-0.07 -1.19l-0.14 -0.47l-0.26 -0.45l-0.36 -0.34l-0.52 -0.26l-0.67 -0.16l-2.02 -0.03l-1.04 0.19l-0.58 0.34l-0.26 0.26l-0.26 0.4l-0.16 0.45l-0.08 1.02l-0.14 0.58l-0.24 0.42l-0.33 0.34l-0.43 0.23l-0.47 0.12l-0.55 0l-0.52 -0.16l-0.59 -0.55l-0.19 -0.31l-0.17 -0.52l0 -0.53l0.14 -0.49l0.29 -0.48l0.33 -0.31l0.66 -0.26l1.12 -0.05l0.64 -0.16l0.48 -0.29l0.43 -0.4l0.3 -0.48l0.17 -0.5l0 -1.42l0.14 -0.64l0.36 -0.6l0.38 -0.35l0.5 -0.31l0.57 -0.17l0.64 0l0.57 0.17l0.62 0.38l0.36 0.38l0.28 0.57l0.1 0.42l0.07 1.55l0.35 0.93l0.46 0.45l0.78 0.38l0.74 0.12l0.97 0l0.64 -0.1l0.48 -0.19l0.52 -0.38l0.26 -0.31l0.26 -0.43l0.15 -0.47l0 -1.43l0.26 -0.88l0.23 -0.33l0.62 -0.52l0.38 -0.19z',
  },
];

/** the stage's plates top to bottom, drawn flat a step back each as the stage explodes them */
const plates = [
  { name: 'UI', holds: 'layouts and components', pen: { ...heavy, fill: 'currentColor' } },
  { name: 'Core', holds: 'page tree, search and i18n', pen: heavy },
  { name: 'Content', holds: 'Markdown files or a CMS', pen: fine },
];

function Legend() {
  return (
    <dl className="grid grid-cols-[auto_auto_1fr] items-center gap-x-4 max-sm:gap-y-1.5">
      {plates.map((plate, i) => (
        <div key={plate.name} className="col-span-3 grid min-h-5 grid-cols-subgrid items-center">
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
      <Stack options={{ search: engines, content: sources }} />
    </Section>
  );
}

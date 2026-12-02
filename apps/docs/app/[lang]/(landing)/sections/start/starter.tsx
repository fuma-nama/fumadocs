'use client';
import {
  createContext,
  type CSSProperties,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  use,
  useState,
} from 'react';
import { Card } from 'fumadocs-ui/components/card';
import { Play } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Grille, Key } from '../../ui/material';
import m from '../../ui/material.module.css';
import { Body, Hint, move, Pane, type Pose, replay, Screen } from '../../ui/stage';
import { text } from '../../ui/story';
import { Command } from '../../ui/command';

/** a file or folder the template creates, with what it's for */
export interface Entry {
  name: string;
  role?: string;
  children?: Entry[];
}

export interface Template {
  framework: string;
  value: string;
  project: Entry;
}

/** the template on the device, which the project under the command follows */
const Selected = createContext<[number, Dispatch<SetStateAction<number>>]>([0, () => {}]);

export function Templates({ children }: { children: ReactNode }) {
  return <Selected value={useState(0)}>{children}</Selected>;
}

/**
 * The screen's page, laid out 272 px wide and drawn at the glass's 264, so its text reads at the
 * card's size. Its cards rise where its "What is Next?" ends.
 */
const zoom = 0.97;

export function Starter({
  templates,
  wide,
  tall,
}: {
  templates: Template[];
  wide: Pose;
  tall: Pose;
}) {
  const [at, setAt] = use(Selected);
  const [used, setUsed] = useState(false);
  const template = templates[at];
  const cards = [`Learn more about ${template.framework}`, 'Learn more about Fumadocs'];

  return (
    <Body
      wide={wide}
      tall={tall}
      baked
      radius={22}
      out={cards.map((title, i) => (
        <Pane
          key={title}
          rise={22 - i * 8}
          at={14 + i * 5}
          className={cn('inset-x-[27px] h-[43px]', i === 0 ? 'top-[212px]' : 'top-[259px]')}
        >
          <div className="w-[253px]" style={{ zoom }}>
            <Card title={title} className="rounded-none border-0 bg-transparent px-4 py-3" />
          </div>
        </Pane>
      ))}
    >
      <Screen className="inset-x-[12px] top-[12px] h-[310px]">
        <div
          key={template.value}
          className={cn(move.render, 'flex w-[272px] flex-col')}
          style={{ zoom, '--at': '2' } as CSSProperties}
        >
          <div className="px-5 pt-4 text-sm leading-[1.55]">
            <p className="text-2xl leading-tight font-semibold">Hello World</p>
            <p className="mt-1.5 text-[15px] text-fd-muted-foreground">Your first document</p>
            <p className="mt-3">
              Welcome to the docs! You can start writing documents in{' '}
              <code className="rounded-sm border bg-fd-muted px-1 py-px font-mono text-[12px]">
                /content/docs
              </code>
              .
            </p>
            <p className="mt-4 text-[17px] font-semibold">What is Next?</p>
          </div>
        </div>
      </Screen>
      <div className="absolute inset-x-0 bottom-0 h-[52px] [--spacing:calc(var(--mm)/10)]">
        <div
          className={cn(
            m.glass,
            'absolute top-[15px] left-[16px] flex h-[22px] w-[140px] items-center overflow-hidden rounded-[5px] px-[9px] font-mono text-[10px] tracking-[0.02em] whitespace-nowrap text-white/85 [font-variant-ligatures:none]',
          )}
        >
          <span
            key={template.value}
            aria-live="polite"
            className={move.arrive}
            style={{ '--at': '0' } as CSSProperties}
          >
            {template.value}
          </span>
        </div>
        <Grille className="absolute top-88 left-830 h-84 w-310" />
        <Key
          label={`Create on ${templates[(at + 1) % templates.length].framework}`}
          icon={Play}
          onClick={(e) => {
            setAt((at + 1) % templates.length);
            setUsed(true);
            replay(e.currentTarget);
          }}
          className="top-130 left-1360"
        />
        <Hint used={used} className="top-130 left-1360 size-124 -translate-1/2 rounded-full" />
      </div>
    </Body>
  );
}

/** each level hangs 18 px in from its parent's stem, the root from the command's */
const row = 20;
const indent = 18;

function Entries({ entries, depth }: { entries: Entry[]; depth: number }) {
  return (
    <ul className="col-span-2 grid grid-cols-subgrid">
      {entries.map((entry) => (
        <li key={entry.name} className="col-span-2 grid grid-cols-subgrid">
          <span
            className="h-5 whitespace-nowrap"
            style={{ paddingInlineStart: 20 + depth * indent }}
          >
            {entry.name}
          </span>
          <span className="h-5 whitespace-nowrap text-ink-muted">{entry.role}</span>
          {entry.children && <Entries entries={entry.children} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  );
}

/**
 * The command, and the project it creates hanging from it by the fine pen: a stem from the plate to
 * the root, and from each folder to its last entry. The heavy pen's dot marks the first page.
 */
export function Project({ command, templates }: { command: string; templates: Template[] }) {
  const [at] = use(Selected);
  const { project } = templates[at];
  let lines = 'M6 -6V10H15';
  let dot = { x: 0, y: 0 };
  let count = 0;
  const walk = (entry: Entry, depth: number) => {
    const y = count++ * row + row / 2;
    if (depth > 0) lines += `M${6 + depth * indent} ${y}h9`;
    if (entry.role === 'your first page') dot = { x: 12 + depth * indent, y };
    if (!entry.children) return;
    const stem = 24 + depth * indent;
    for (const child of entry.children) {
      lines += `M${stem} ${y + 6}V${count * row + row / 2}`;
      walk(child, depth + 1);
    }
  };
  walk(project, 0);

  return (
    <div className="grid justify-items-start gap-y-1.5">
      <Command command={command} />
      <figure className={cn(text.readout, 'relative grid grid-cols-[auto_1fr] gap-x-4')}>
        <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
          <path d={lines} fill="none" stroke="currentColor" strokeWidth={1.5} opacity={0.45} />
          <circle cx={dot.x} cy={dot.y} r={3.5} fill="currentColor" />
        </svg>
        <figcaption className="sr-only">The files it creates</figcaption>
        <Entries entries={[project]} depth={0} />
      </figure>
    </div>
  );
}

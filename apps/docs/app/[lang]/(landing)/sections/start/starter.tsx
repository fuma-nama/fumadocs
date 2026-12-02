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
import { Menu, Play, Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Grille, Key, Led } from '../../ui/material';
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

/** the screen's page is laid out 300 px wide, and drawn at the glass's 225 */
const zoom = 0.75;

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
          className={cn('inset-x-[33px] h-[35px]', i === 0 ? 'top-[218px]' : 'top-[258px]')}
        >
          <div className="w-[260px] [zoom:0.75]">
            <Card title={title} className="rounded-none border-0 bg-transparent px-4 py-3" />
          </div>
        </Pane>
      ))}
    >
      <Screen className="inset-x-[12px] top-[12px] h-[296px]">
        <div
          key={template.value}
          className={cn(move.render, 'flex w-[300px] flex-col')}
          style={{ zoom, '--at': '2' } as CSSProperties}
        >
          <div className="flex h-11 items-center justify-end gap-1 border-b px-3 text-fd-muted-foreground">
            <Search className="size-8 p-2" />
            <Menu className="size-8 p-2" />
          </div>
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
            <pre className="mt-2.5 rounded-lg border bg-fd-secondary px-3 py-2.5 font-mono text-[12px]">
              console.log(&apos;Hello World&apos;);
            </pre>
            <p className="mt-4 text-[17px] font-semibold">What&apos;s next?</p>
          </div>
        </div>
      </Screen>
      <div className="absolute inset-x-0 top-[308px] bottom-0 [--spacing:calc(var(--mm)/10)]">
        <div
          className={cn(
            m.glass,
            'absolute top-90 left-80 flex h-110 w-680 items-center overflow-hidden rounded-[5px] px-[9px] font-mono text-[10px] tracking-[0.02em] whitespace-nowrap text-white/85 [font-variant-ligatures:none]',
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
        <Grille className="absolute top-100 left-820 h-84 w-310" />
        {templates.map((item, i) => (
          <Led
            key={item.value}
            on={i === at}
            r={0.6}
            className="top-320"
            style={{ left: `calc(var(--mm) * ${12 + i * 6})` }}
          />
        ))}
        <Key
          label={`Create on ${templates[(at + 1) % templates.length].framework}`}
          icon={Play}
          variant="orange"
          onClick={(e) => {
            setAt((at + 1) % templates.length);
            setUsed(true);
            replay(e.currentTarget);
          }}
          className="top-320 left-1120"
        />
        <Hint used={used} className="top-320 left-1120 size-124 -translate-1/2 rounded-full" />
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

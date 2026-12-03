import type { CSSProperties } from 'react';
import core from 'fumadocs-core/package.json';
import { asMarkdown, md } from 'fumadocs-core/server';
import { bundledLanguagesInfo } from 'shiki';
import { cn } from '@/lib/cn';
import { row } from '../../markdown';
import { fine, heavy, Pen, Section, text } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { copy } from '../../content';
import { Callout } from 'fumadocs-ui/components/callout';
import { Card } from './card';
import { page } from './data';
import { machine, pose } from './pose';
import s from './scene.module.css';

const { title, body } = copy.write;

// `fumadocs-core` ships each remark and rehype plugin as its own export
let plugins = 0;
for (const entry of Object.keys(core.exports))
  if (/^\.\/mdx-plugins\/(remark|rehype)-[a-z-]+$/.test(entry)) plugins++;

/** a wave of the fine pen under `n` characters, one to a character */
function squiggle(n: number) {
  let d = 'M0 3';
  for (let i = 0; i < n; i++) d += `Q${i * 10 + 2.5} 0.5 ${i * 10 + 5} 3T${i * 10 + 10} 3`;
  return d;
}

/** the machine's place and millimetre in either frame, for `.mount` */
const mount: Record<string, string> = { '--depth': String(machine.depth) };
for (const frame of ['wide', 'tall'] as const)
  for (const [key, value] of Object.entries(pose[frame]))
    mount[`--${frame[0]}${key}`] = String(value);

/** the log's top left and width in each frame, on the floor clear of the card */
const log = {
  '--wl': '28px',
  '--wt': '440px',
  '--ww': '584px',
  '--tl': '14px',
  '--tt': '354px',
  '--tw': '332px',
};

export async function Write() {
  const Page = page.body;
  const source = page._exports.manuscript as string;
  const raised = page._exports.raised as string;
  const lines = source.trimEnd().split('\n');
  const error = diagnose(lines, raised);

  if (asMarkdown())
    return row(
      copy.write,
      `\`${page.info.path}\`:`,
      md`${<pre data-lang="mdx">{source}</pre>}`,
      md`${<pre data-lang="txt">{`${error.file}:${error.line}:${error.column} - error ${error.tsc}: ${error.message}`}</pre>}`,
    );

  const gutter = String(error.code.length).length + 1;

  return (
    <Section
      id="write"
      layout="start"
      title={title}
      body={body}
      metrics={[
        { value: plugins, label: 'Markdown plugins', href: '/docs/headless/mdx' },
        {
          value: bundledLanguagesInfo.length,
          label: 'code languages',
          href: '/docs/headless/mdx/rehype-code',
        },
      ]}
      emblem={
        <>
          <circle cx={62} cy={50} r={34} fill="currentColor" />
          <path d="M6 44V56" {...fine} />
          <path d="M6 50H28" {...heavy} />
          <path
            d="M31 50Q34.5 43 38 50T45 50T52 50T59 50T66 50T73 50T80 50T87 50"
            {...heavy}
            stroke="var(--paper)"
          />
          <path d="M6 94H62" {...fine} />
        </>
      }
      marks={{ under: page.info.path, sides: ['<Callout>', 'twoslash'] }}
      closure={
        <p className={cn(text.readout, '[text-box:trim-start_cap_alphabetic]')}>
          <span className="relative">
            {error.file}:{error.line}:{error.column}
            <Pen
              className="absolute inset-x-0 top-full mt-1 h-2 text-orange"
              viewBox="0 0 100 8"
              d="M1 4.5Q6.2 0.5 11.4 4.5T21.8 4.5T32.2 4.5T42.6 4.5T53 4.5T63.4 4.5T73.8 4.5T84.2 4.5T94.6 4.5Q97 6.2 99 5"
            />
          </span>{' '}
          {error.tsc}
        </p>
      }
    >
      <Stage
        set="write"
        overlay={
          // the build's log, flat over the picture: the page's code block, and the check that
          // failed on it. The wide frame sets it at the readout's size on screen, up to the 14 px
          // type the floor clear of the card holds; on a phone that size would wrap the example.
          <pre
            className={cn(
              s.log,
              'absolute font-mono text-[min(14px,11px/var(--camera-zoom))] leading-[min(20px,16px/var(--camera-zoom))] whitespace-pre-wrap text-ink [font-variant-ligatures:none] @max-[480px]:text-[10.5px] @max-[480px]:leading-[17.5px]',
            )}
            style={log as CSSProperties}
          >
            {/* the page and the code block in it, as a build names them */}
            <span
              className={cn(s.line, 'block text-ink-muted')}
              style={{ '--at': '24' } as CSSProperties}
            >
              {page.info.path}:{error.fence} › {error.file}
            </span>
            {error.code.map((line, i) => (
              <span
                key={i}
                className={cn(s.line, 'relative block whitespace-pre')}
                style={{ '--at': String(27 + i * 2) } as CSSProperties}
              >
                <span className="text-ink-muted">{String(i + 1).padEnd(gutter)}</span>
                {line}
                {i + 1 === error.line && (
                  <span
                    className="absolute top-[calc(100%-0.3em)] flex h-[0.45em]"
                    style={{ left: `${gutter + error.column - 1}ch`, width: `${error.span}ch` }}
                  >
                    <Pen
                      className="size-full text-orange"
                      viewBox={`0 0 ${error.span * 10} 6`}
                      d={squiggle(error.span)}
                    />
                  </span>
                )}
              </span>
            ))}
            <span
              className={cn(s.line, 'mt-[0.55em] block text-orange-ink')}
              style={{ '--at': String(31 + error.code.length * 2) } as CSSProperties}
            >
              {error.file}:{error.line}:{error.column} - error {error.tsc}: {error.message}
            </span>
          </pre>
        }
      >
        {/* where the set draws the machine: the middle of its face's bottom edge, the face up */}
        <div className={s.mount} style={mount as CSSProperties}>
          <Card>
            {/* the page as the docs render it, down to its example, which the log prints */}
            <h1 className="mb-2 text-[1.75em] leading-tight font-semibold">{page.title}</h1>
            <p className="mb-6 text-lg text-fd-muted-foreground">{page.description}</p>
            <div className="prose [&>h2]:mb-4 [&>p]:mb-4">
              <Page components={{ Callout, pre: () => null }} />
            </div>
          </Card>
        </div>
      </Stage>
    </Section>
  );
}

function diagnose(lines: string[], raised: string) {
  const fence = lines.findIndex((line) => line.startsWith('```ts'));
  const end = lines.indexOf('```', fence + 1);
  const at = lines.findLastIndex((line) => line.includes('slugify('));
  const call = lines[at];
  const open = call.lastIndexOf('(') + 1;
  // the compiler's line, as `tsc` prints it, or as Twoslash's report carries it
  const [, number = '', message = raised] =
    /^error TS(\d+):\s*(.*)$/m.exec(raised) ?? /^\[(\d+)\] \S+ - (.+)$/m.exec(raised) ?? [];
  return {
    file: /title="([^"]+)"/.exec(lines[fence])?.[1],
    /** the code block's line in the page */
    fence: fence + 1,
    code: lines.slice(fence + 1, end),
    line: at - fence,
    column: open + 1,
    /** the argument's length, which the check underlines */
    span: call.indexOf(')', open) - open,
    tsc: number && `TS${number}`,
    message,
  };
}

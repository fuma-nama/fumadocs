import type { ComponentProps, CSSProperties } from 'react';
import core from 'fumadocs-core/package.json';
import { asMarkdown, md } from 'fumadocs-core/server';
import { DocsBody } from 'fumadocs-ui/layouts/docs/page';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import { bundledLanguagesInfo } from 'shiki';
import { getMDXComponents } from '@/components/mdx';
import { cn } from '@/lib/cn';
import { row } from '../../markdown';
import { fine, heavy, Pen, Section, text } from '../../ui/story';
import { Body, move, Screen, Stage } from '../../ui/stage';
import { Grille, Led } from '../../ui/material';
import m from '../../ui/material.module.css';
import { copy } from '../../content';
import { Cartridge } from './cartridge';
import { page } from './data';
import { pose } from './pose';

const { title, body } = copy.write;

// `fumadocs-core` ships each remark and rehype plugin as its own export
let plugins = 0;
for (const entry of Object.keys(core.exports))
  if (/^\.\/mdx-plugins\/(remark|rehype)-[a-z-]+$/.test(entry)) plugins++;

const { pre: Pre } = defaultMdxComponents;

function components(error: string) {
  return getMDXComponents({
    pre: ({ children, ...props }: ComponentProps<'pre'>) => (
      <div className="twoslash">
        <Pre {...props}>
          {children}
          <div
            className={cn(move.arrive, 'twoslash-error-line mt-1 px-2 py-1 whitespace-pre-wrap!')}
            style={{ '--at': '12' } as CSSProperties}
          >
            {error}
          </div>
        </Pre>
      </div>
    ),
  });
}

export async function Write() {
  const source = page._exports.manuscript as string;
  const raised = page._exports.raised as string;
  const lines = source.trimEnd().split('\n');
  const error = diagnose(lines, raised);

  if (asMarkdown())
    return row(
      copy.write,
      `\`${page.info.path}\`:`,
      md`${<pre data-lang="mdx">{source}</pre>}`,
      md`${<pre data-lang="txt">{`${error.file}:${error.line}:${error.column} - error ${error.code}: ${error.message}`}</pre>}`,
    );

  const Page = page.body;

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
          {error.code}
        </p>
      }
    >
      <Stage set="write">
        <Body
          wide={pose.wide}
          tall={pose.tall}
          baked
          radius={16}
          out={
            <Cartridge
              file={page.info.path}
              source={lines.slice(lines.findIndex((line) => line.startsWith('<Callout')))}
            />
          }
        >
          <span
            aria-hidden
            className="absolute top-0 left-[calc(58%-5px)] h-[9px] @max-[480px]:left-[calc(40%-5px)] w-[130px] rounded-b-[5px] bg-(--hole) shadow-[inset_0_-1px_0_var(--rim)]"
          />
          <Screen className="inset-x-[14px] top-[14px] bottom-[46px]">
            <DocsBody
              className={cn(
                move.render,
                'overflow-hidden p-3.5 [zoom:0.66] @max-[480px]:[zoom:0.56] [&_figure]:my-0 [&>*:first-child]:mt-0 [&>h2]:hidden [&>p]:hidden [&>[data-point]]:my-3',
              )}
              style={{ '--at': '5' } as CSSProperties}
            >
              <span className="block text-lg leading-tight font-semibold">{page.title}</span>
              {/* the message broken where the screen ends, before its second clause */}
              <Page
                components={components(
                  `${error.code}: ${error.message.replace(/ (to parameter)/, '\n$1')}`,
                )}
              />
            </DocsBody>
          </Screen>
          <div className="absolute inset-x-[16px] bottom-0 flex h-[46px] items-center gap-[12px] [--spacing:calc(var(--mm)/10)]">
            <div
              className={cn(
                m.glass,
                'flex h-[22px] items-center gap-[10px] rounded-[5px] px-[10px] font-mono text-[10px] tracking-[0.04em] text-white/85',
              )}
            >
              <span>{error.code}</span>
              <span className="text-white/45">
                {error.line}:{error.column}
              </span>
            </div>
            <Led on r={0.6} className="relative top-auto left-auto translate-none" />
            <Grille className="ms-auto h-84 w-310" />
          </div>
        </Body>
      </Stage>
    </Section>
  );
}

function diagnose(lines: string[], raised: string) {
  const fence = lines.findIndex((line) => line.startsWith('```ts'));
  const at = lines.findLastIndex((line) => line.includes('slugify('));
  const call = lines[at];
  const open = call.lastIndexOf('(') + 1;
  // the compiler's line, as `tsc` prints it, or as Twoslash's report carries it
  const [, number = '', message = raised] =
    /^error TS(\d+):\s*(.*)$/m.exec(raised) ?? /^\[(\d+)\] \S+ - (.+)$/m.exec(raised) ?? [];
  const code = number && `TS${number}`;
  return {
    file: /title="([^"]+)"/.exec(lines[fence])?.[1],
    line: at - fence,
    column: open + 1,
    call,
    argument: call.slice(open, call.indexOf(')', open)),
    code,
    message,
  };
}

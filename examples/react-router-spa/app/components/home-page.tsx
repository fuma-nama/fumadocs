import Link from 'fumadocs-core/link';
import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock';
import {
  CodeBlockTab,
  CodeBlockTabs,
  CodeBlockTabsList,
  CodeBlockTabsTrigger,
} from 'fumadocs-ui/components/codeblock';
import type { ComponentProps, CSSProperties } from 'react';

// The text of the home page. Change it for your product, the design works as it is.
export const content = {
  // the product's name: its first letter is drawn large as the page's picture
  name: 'Product',
  // what the product is for, in one line
  title: 'Say what your product is for in one line.',
  // one sentence on who it is for, and what they get from it
  description: 'Say who it is for, and what they get from it.',
  // the main parts of the docs, two to six, not every page
  links: [
    {
      title: 'Name the first thing to read',
      description: 'Say what the reader gets from it.',
      href: '/docs',
    },
    {
      title: 'Name the next part',
      description: 'Say what the reader gets from it.',
      href: '/docs',
    },
    {
      title: 'Name another part',
      description: 'Say what the reader gets from it.',
      href: '/docs',
    },
  ],
  // optional: the product at work in code, one short example per tab. Leave empty when the product has no code
  examples: [] as { title: string; lang: string; code: string }[],
};

const arrow = (
  <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0 rtl:-scale-x-100">
    <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

/** the frame of a code block in tabs. The code block of the UI package doesn't detect tabs that the CLI copied into the project */
const inTabs = '-mx-px rounded-none bg-fd-secondary last:rounded-b-xl';

export function HomePage() {
  const { links, examples } = content;
  const [firstExample] = examples;
  const glyph = initial(content.name);
  // the letter stands on the last column of the links, five and six links take two rows of three
  const columns = Math.max((links.length <= 4 ? links.length : Math.ceil(links.length / 2)) - 1, 1);
  const grid =
    'grid grid-cols-1 gap-x-10 px-(--gutter) sm:grid-cols-[minmax(0,1fr)_var(--letter-w)] min-[56rem]:grid-cols-[repeat(var(--columns),minmax(0,1fr))_var(--letter-w)]';

  return (
    <main
      style={
        {
          '--columns': columns,
          '--glyph': glyph[0],
          // rows of links, which the letter leaves room for on the first screen
          '--narrow-rows': Math.ceil(links.length / 2),
          '--wide-rows': links.length > 4 ? 2 : 1,
        } as CSSProperties
      }
      className="flex flex-1 flex-col overflow-x-clip pb-24 [--gutter:max(1rem,calc(50%-var(--fd-layout-width,1400px)/2+1rem))] [--letter-h:15rem] [--letter-w:calc(var(--letter-h)*var(--glyph)/5)] [--rows:var(--narrow-rows)] sm:[--letter-h:max(14rem,min(calc(100svh-11rem-var(--rows)*7.5rem),36rem,calc(40vw*5/var(--glyph))))] min-[56rem]:[--rows:var(--wide-rows)]"
    >
      <section className={`${grid} items-end gap-y-14 pt-[clamp(2rem,6svh,5rem)]`}>
        <div className="flex flex-col items-start sm:col-[1/-2] sm:self-center sm:pb-[clamp(1rem,4svh,3rem)]">
          {content.name && (
            <p className="mb-5 text-sm font-medium text-fd-muted-foreground">{content.name}</p>
          )}
          <h1 className="max-w-[18ch] text-[clamp(2.25rem,4.4vw,3.25rem)] leading-[1.06] font-medium tracking-[-0.025em] text-balance wrap-anywhere">
            {content.title}
          </h1>
          <p className="mt-6 max-w-[34rem] text-base leading-relaxed text-pretty md:text-lg">
            {content.description}
          </p>
          <Link
            href={links[0]?.href ?? '/docs'}
            className="mt-8 inline-flex h-11 items-center gap-2.5 rounded-full bg-fd-primary ps-6 pe-5 text-[0.9375rem] font-medium text-fd-primary-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            Read the docs
            {arrow}
          </Link>
        </div>
        <Initial glyph={glyph} className="h-(--letter-h) w-(--letter-w) sm:col-start-[-2]" />
      </section>

      <div className="relative z-1 border-t border-fd-foreground dark:border-fd-foreground/55" />

      <nav aria-label="Documentation" className={`${grid} -mt-px`}>
        {links.map((link, i) => (
          <Link
            key={link.href + link.title}
            href={link.href}
            className="group relative flex flex-col border-t border-fd-border pt-8 pb-8 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fd-primary"
          >
            <span
              aria-hidden
              className={`absolute -top-px start-0 origin-top transition-transform group-hover:scale-y-150 motion-reduce:transition-none ${i === 0 ? 'h-7 w-[3px] bg-fd-primary' : 'h-5 w-px bg-fd-foreground'}`}
            />
            <span className="flex items-center gap-1.5 font-medium">
              <span className="min-w-0 wrap-anywhere">{link.title}</span>
              <span className="text-fd-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-fd-foreground motion-reduce:transition-none rtl:group-hover:-translate-x-0.5">
                {arrow}
              </span>
            </span>
            <span className="mt-1.5 text-sm leading-relaxed text-fd-muted-foreground text-pretty">
              {link.description}
            </span>
          </Link>
        ))}
      </nav>

      {firstExample && (
        <section aria-label="Examples" className={`${grid} pt-6`}>
          <div className="col-span-full min-w-0 min-[56rem]:col-[1/-2]">
            {examples.length === 1 ? (
              <DynamicCodeBlock
                lang={firstExample.lang}
                code={firstExample.code}
                codeblock={{ title: firstExample.title }}
              />
            ) : (
              <CodeBlockTabs defaultValue={firstExample.title}>
                <CodeBlockTabsList>
                  {examples.map((example) => (
                    <CodeBlockTabsTrigger key={example.title} value={example.title}>
                      {example.title}
                    </CodeBlockTabsTrigger>
                  ))}
                </CodeBlockTabsList>
                {examples.map((example) => (
                  <CodeBlockTab key={example.title} value={example.title}>
                    <DynamicCodeBlock
                      lang={example.lang}
                      code={example.code}
                      codeblock={{ className: inTabs }}
                    />
                  </CodeBlockTab>
                ))}
              </CodeBlockTabs>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

/**
 * Capitals constructed on a grid five modules tall: stems, bars and quarter arcs are strokes one
 * module wide, diagonals are filled bands one module wide across, and every terminal is cut flat
 * on the cap line, the baseline or the side of the box.
 */
const glyphs: Record<string, [width: number, stroke: string, fill?: string]> = {
  A: [4, 'M.5 5V2a1.5 1.5 0 0 1 3 0v3M.5 3.25h3'],
  B: [4, 'M.5 0v5M.5.5h2a1 1 0 0 1 0 2H.5m0 0h2a1 1 0 0 1 0 2H.5'],
  C: [4, 'M4 .5H2A1.5 1.5 0 0 0 .5 2v1A1.5 1.5 0 0 0 2 4.5h2'],
  D: [4, 'M.5 0v5M.5.5H2A1.5 1.5 0 0 1 3.5 2v1A1.5 1.5 0 0 1 2 4.5H.5'],
  E: [4, 'M4 .5H.5v4H4M.5 2.5h3'],
  F: [4, 'M4 .5H.5V5M.5 2.5h3'],
  G: [4, 'M4 .5H2A1.5 1.5 0 0 0 .5 2v1A1.5 1.5 0 0 0 2 4.5h1.5v-2H2'],
  H: [4, 'M.5 0v5M3.5 0v5M.5 2.5h3'],
  I: [3, 'M0 .5h3M0 4.5h3M1.5 0v5'],
  J: [4, 'M3.5 0v3a1.5 1.5 0 0 1-3 0'],
  K: [4, 'M.5 0v5', 'M3 0h1L1 3.75H0ZM1.4 2h1L4 5H3Z'],
  L: [4, 'M.5 0v4.5H4'],
  M: [5, 'M.5 5V1.5a1 1 0 0 1 2 0V5m0-3.5a1 1 0 0 1 2 0V5'],
  N: [4, 'M.5 0v5M3.5 0v5', 'M0 0h1l3 5H3Z'],
  O: [4, 'M2 .5A1.5 1.5 0 0 1 3.5 2v1a1.5 1.5 0 0 1-3 0V2A1.5 1.5 0 0 1 2 .5Z'],
  P: [4, 'M.5 0v5M.5.5H2a1.5 1.5 0 0 1 0 3H.5'],
  Q: [4, 'M2 .5A1.5 1.5 0 0 1 3.5 2v1a1.5 1.5 0 0 1-3 0V2A1.5 1.5 0 0 1 2 .5ZM2.4 3.1l2 3'],
  R: [4, 'M.5 0v5M.5.5H2a1.5 1.5 0 0 1 0 3H.5', 'M2 3h1l1 2H3Z'],
  S: [4, 'M4 .5H1.5a1 1 0 0 0 0 2h1a1 1 0 0 1 0 2H0'],
  T: [4, 'M0 .5h4M2 0v5'],
  U: [4, 'M.5 0v3a1.5 1.5 0 0 0 3 0V0'],
  V: [4, '', 'M0 0h1l1.5 5h-1ZM3 0h1L2.5 5h-1Z'],
  W: [5, 'M.5 0v3.5a1 1 0 0 0 2 0V0m0 3.5a1 1 0 0 0 2 0V0'],
  X: [4, '', 'M0 0h1l3 5H3ZM3 0h1L1 5H0Z'],
  Y: [4, 'M2 2.5V5', 'M0 0h1l1.5 2.5h-1ZM3 0h1L2.5 2.5h-1Z'],
  Z: [4, 'M0 .5h4M0 4.5h4', 'M3 1h1L1 4H0Z'],
  '0': [4, 'M2 .5A1.5 1.5 0 0 1 3.5 2v1a1.5 1.5 0 0 1-3 0V2A1.5 1.5 0 0 1 2 .5Z'],
  '1': [3, 'M0 .5h1.5V5'],
  '2': [4, 'M.5 2a1.5 1.5 0 0 1 3 0M0 4.5h4', 'M3 2h1L1 4H0Z'],
  '3': [4, 'M0 .5h2.5a1 1 0 0 1 0 2h-1m1 0a1 1 0 0 1 0 2H0'],
  '4': [4, 'M2.5 0v5M4 3.5H.5V0'],
  '5': [4, 'M4 .5H.5v2h2a1 1 0 0 1 0 2H0'],
  '6': [
    4,
    'M3.5.5H2A1.5 1.5 0 0 0 .5 2v1.5m1 1a1 1 0 0 1-1-1 1 1 0 0 1 1-1h1a1 1 0 0 1 1 1 1 1 0 0 1-1 1Z',
  ],
  '7': [4, 'M0 .5h4', 'M3 1h1L2 5H1Z'],
  '8': [4, 'M1.5.5h1a1 1 0 0 1 0 2h-1a1 1 0 0 1 0-2Zm0 2h1a1 1 0 0 1 0 2h-1a1 1 0 0 1 0-2Z'],
  '9': [
    4,
    'M.5 4.5H2A1.5 1.5 0 0 0 3.5 3V1.5m-1-1a1 1 0 0 1 1 1 1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1 1 1 0 0 1 1-1Z',
  ],
};

/** A name without a Latin letter or digit, or no name, gets a disc standing on the line. */
const disc: [number, string, string] = [4, '', 'M0 3a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z'];

/** the glyph of the first letter or digit of a name */
function initial(name: string) {
  // decompose accents, so É draws E
  const char = /[\p{L}\p{N}]/u.exec(name.normalize('NFD'))?.[0].toUpperCase();
  return (char && glyphs[char]) || disc;
}

function Initial({
  glyph: [width, stroke, fill],
  ...props
}: { glyph: (typeof glyphs)[string] } & ComponentProps<'svg'>) {
  let marks = '';
  for (let x = 0; x < width; x++)
    for (let y = 0; y < 5; y++) marks += `M${x - 0.07} ${y}h.14M${x} ${y - 0.07}v.14`;
  const shape = (color: string) => (
    <>
      {stroke && <path d={stroke} fill="none" stroke={color} strokeWidth={1} />}
      {fill && <path d={fill} fill={color} />}
    </>
  );

  return (
    <svg aria-hidden viewBox={`0 0 ${width} 5`} overflow="visible" {...props}>
      <mask id="minimal-initial" maskUnits="userSpaceOnUse" x="0" y="0" width={width} height="5">
        {shape('white')}
      </mask>
      <path
        d={marks}
        className="stroke-fd-muted-foreground dark:stroke-fd-muted-foreground/60"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      <svg viewBox={`0 0 ${width} 5`}>{shape('var(--color-fd-primary)')}</svg>
      <path
        d={marks}
        mask="url(#minimal-initial)"
        stroke="var(--color-fd-primary-foreground)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

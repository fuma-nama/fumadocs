import Link from 'fumadocs-core/link';
import {
  CodeBlockTab,
  CodeBlockTabs,
  CodeBlockTabsList,
  CodeBlockTabsTrigger,
} from 'fumadocs-ui/components/codeblock';
import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock';

// The text of the home page. Change it for your product, the design works as it is.
export const content = {
  // the product's name as people write it: the page draws it in constructed lettering
  name: 'Product',
  // what the product is for, in one line
  title: 'Say what your product is for in one line.',
  // one sentence on who it is for, and what they get from it
  description: 'Say who it is for, and what they get from it.',
  // the main parts of the docs, two to six, not every page: each is an index tab on the cover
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
    { title: 'Name another part', description: 'Say what the reader gets from it.', href: '/docs' },
  ],
  // optional: the product at work in code, one short example per tab. Leave empty when the product has no code
  examples: [] as { title: string; lang: string; code: string }[],
};

// The lettering's grid, in pens. y grows downwards from the baseline's centreline: the x-height is at -3.25, the
// ascender's outer edge at -6 and the descender's at 2.25. Open ends sit on the outer edges, so stems stop flush.
const ascender = -6;
const descenderEnd = 2.25;
const tracking = 1.25;
const linePitch = 9.5;
// the widest line, in pens, before a name breaks at a space: about ten letters, so that a name of two words stacks
const lineMax = 60;

// An angular lowercase in one pen, square corners and 45° cuts, after the period's racing-game
// lettering. `w` is the glyph's width at the centreline, `d` its strokes as SVG path data.
const glyphs: Record<string, { w: number; d: string }> = {
  a: { w: 4, d: 'M0 -3.25 4 -3.25 4 0.5M4 -1.5 0 -1.5 0 0 4 0' },
  b: { w: 4, d: 'M0 -6 0 0 4 0 4 -3.25 0 -3.25' },
  c: { w: 4, d: 'M4.5 -3.25 0 -3.25 0 0 4.5 0' },
  d: { w: 4, d: 'M4 -6 4 0 0 0 0 -3.25 4 -3.25' },
  e: { w: 4, d: 'M0 -1.5 4 -1.5 4 -3.25 0 -3.25 0 0 4.5 0' },
  f: { w: 3, d: 'M1 0.5 1 -5.5 3.5 -5.5M-0.5 -3.25 3 -3.25' },
  g: { w: 4, d: 'M4 -3.25 0 -3.25 0 0 4 0M4 -3.75 4 1.75 -0.5 1.75' },
  h: { w: 4, d: 'M0 -6 0 0.5M0 -3.25 4 -3.25 4 0.5' },
  i: { w: 0, d: 'M0 -3.75 0 0.5M0 -6 0 -4.75' },
  j: { w: 1, d: 'M1 -3.75 1 1.75 -0.5 1.75M1 -6 1 -4.75' },
  k: { w: 4, d: 'M0 -6 0 0.5M4 -3.75 4 -2.75 3 -1.5 0 -1.5M3 -1.5 4 -0.5 4 0.5' },
  l: { w: 0, d: 'M0 -6 0 0.5' },
  m: { w: 6, d: 'M0 0.5 0 -3.25 6 -3.25 6 0.5M3 -3.25 3 0.5' },
  n: { w: 4, d: 'M0 0.5 0 -3.25 4 -3.25 4 0.5' },
  o: { w: 4, d: 'M0 -3.25 4 -3.25 4 0 0 0Z' },
  p: { w: 4, d: 'M0 2.25 0 -3.25 4 -3.25 4 0 0 0' },
  q: { w: 4, d: 'M4 2.25 4 -3.25 0 -3.25 0 0 4 0' },
  r: { w: 3, d: 'M0 0.5 0 -3.25 3.5 -3.25' },
  s: { w: 4, d: 'M4.5 -3.25 0 -3.25 0 -1.5 4 -1.5 4 0 -0.5 0' },
  t: { w: 3, d: 'M1 -5 1 0 3.5 0M-0.5 -3.25 3.5 -3.25' },
  u: { w: 4, d: 'M0 -3.75 0 0 4 0M4 -3.75 4 0.5' },
  v: { w: 4, d: 'M0 -3.75 0 -1.5 2 0.5 4 -1.5 4 -3.75' },
  w: { w: 6, d: 'M0 -3.75 0 0 6 0 6 -3.75M3 -3.75 3 0' },
  x: { w: 4, d: 'M0 -3.75 0 -2.75 4 -0.5 4 0.5M4 -3.75 4 -2.75 0 -0.5 0 0.5' },
  y: { w: 4, d: 'M0 -3.75 0 0 4 0M4 -3.75 4 1.75 -0.5 1.75' },
  z: { w: 4, d: 'M-0.5 -3.25 4 -3.25 0 0 4.5 0' },
  '0': { w: 4, d: 'M0 -5.5 4 -5.5 4 0 0 0Z' },
  '1': { w: 2, d: 'M-0.5 -5.5 2 -5.5 2 0.5' },
  '2': { w: 4, d: 'M-0.5 -5.5 4 -5.5 4 -2.75 0 -2.75 0 0 4.5 0' },
  '3': { w: 4, d: 'M-0.5 -5.5 4 -5.5 4 0 -0.5 0M1 -2.75 4 -2.75' },
  '4': { w: 4, d: 'M0 -6 0 -2 4.5 -2M3.5 -3.75 3.5 0.5' },
  '5': { w: 4, d: 'M4.5 -5.5 0 -5.5 0 -3 4 -3 4 0 -0.5 0' },
  '6': { w: 4, d: 'M4.5 -5.5 0 -5.5 0 0 4 0 4 -3 0 -3' },
  '7': { w: 4, d: 'M-0.5 -5.5 4 -5.5 4 -4.5 1 -1.5 1 0.5' },
  '8': { w: 4, d: 'M0 -5.5 4 -5.5 4 0 0 0ZM0 -2.75 4 -2.75' },
  '9': { w: 4, d: 'M4 -2.5 0 -2.5 0 -5.5 4 -5.5 4 0 -0.5 0' },
  '.': { w: 0, d: 'M0 -0.5 0 0.5' },
  '-': { w: 2, d: 'M-0.5 -1.5 2.5 -1.5' },
  '+': { w: 3, d: 'M-0.5 -1.5 3.5 -1.5M1.5 -3.5 1.5 0.5' },
  '/': { w: 4, d: 'M0 0.5 0 -0.5 4 -4.5 4 -6' },
  ' ': { w: 0.5, d: '' },
};

const advance = (char: string) => (glyphs[char]?.w ?? Infinity) + 1 + tracking;
const measure = (text: string) => [...text].reduce((sum, char) => sum + advance(char), -tracking);

/** the frame of a code block in tabs. The code block of the UI package doesn't detect tabs that the CLI copied into the project */
const inTabs = '-mx-px rounded-none bg-fd-secondary last:rounded-b-xl';

/**
 * The name in the constructed lowercase, broken at spaces into lines of at most `lineMax` pens, or
 * `undefined` when it has a character the alphabet lacks.
 */
function lettering(name: string) {
  const lines: string[] = [];
  for (const word of name.trim().toLowerCase().split(/\s+/)) {
    if (measure(word) === Infinity) return;
    const last = lines.length - 1;
    if (last >= 0 && measure(`${lines[last]} ${word}`) <= lineMax) lines[last] += ` ${word}`;
    else if (word) lines.push(word);
  }
  const paths: { d: string; x: number; y: number }[] = [];
  let width = 0;
  // where the last line ends, for the cursor to start
  let end = 0;
  lines.forEach((line, row) => {
    let x = 0.5;
    for (const char of line) {
      const glyph = glyphs[char];
      if (glyph?.d) paths.push({ d: glyph.d, x, y: row * linePitch });
      x += advance(char);
    }
    end = x - tracking - 0.5;
    width = Math.max(width, end);
  });
  return { paths, width, end, rows: lines.length };
}

/** The name's characters in binary, read down the spine: one bar per bit, thick for 1, thin for 0. */
function Barcode({ text }: { text: string }) {
  const bars: { y: number; h: number }[] = [];
  let y = 0;
  for (const char of text.slice(0, 8)) {
    const code = char.codePointAt(0) ?? 0;
    for (let bit = 6; bit >= 0; bit--) {
      const h = (code >> bit) & 1 ? 2 : 1;
      bars.push({ y, h });
      y += h + 1;
    }
  }
  return (
    <svg
      aria-hidden
      viewBox={`0 0 10 ${y}`}
      className="w-3 shrink-0"
      style={{ height: `${y * 1.25}px` }}
    >
      {bars.map((b) => (
        <rect key={b.y} y={b.y} width={10} height={b.h} fill="currentColor" />
      ))}
    </svg>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}.`;

export function HomePage() {
  const { name, title, description, links, examples } = content;
  const [firstExample] = examples;
  const said = name.trim().replace(/[.!?]+$/, '');
  const letters = said ? lettering(said) : undefined;
  // how far the last line's baseline sits below the first's, where the cursor runs out
  const drop = ((letters?.rows ?? 1) - 1) * linePitch;
  // the lettering's size in pens and the count of tabs under it, for the cover to scale one pen until both fit the screen
  const measures: Record<`--${string}`, number> = {
    '--w': letters?.width ?? lineMax,
    '--b': drop,
    '--n': links.length,
  };

  return (
    <div className="@container mx-auto w-full max-w-(--fd-layout-width) pt-6 pb-24 md:px-4 md:pt-10">
      <div
        style={measures}
        className="grid [--u:min(1.5rem,(100cqw-4rem)/(var(--w)+4.5),10rem/(var(--b)+8.25))] md:grid-cols-[minmax(0,1fr)_17rem] md:[--u:min(1.625rem,(100cqw-22.25rem)/(var(--w)+4.5),14rem/(var(--b)+8.25),max(1rem,(100svh-9.5rem-var(--n)*5.75rem)/(var(--b)+6)))] lg:[--u:min(1.75rem,(100cqw-22.25rem)/(var(--w)+4.5),15rem/(var(--b)+8.25),max(1rem,(100svh-9.5rem-var(--n)*5.75rem)/(var(--b)+6)))]"
      >
        {/* The cover: one flat field of the spot colour with the name and the pitch knocked out of
            it, and a folder tab on top that says what it holds. */}
        <div className="flex flex-col">
          <p className="w-fit bg-fd-primary ps-4 pe-9 pt-2 pb-1 font-mono text-[0.6875rem] leading-5 text-fd-primary-foreground [clip-path:polygon(0_0,calc(100%-1.25rem)_0,100%_100%,0_100%)] rtl:[clip-path:polygon(0_100%,1.25rem_0,100%_0,100%_100%)]">
            {said && `${said}. `}Documentation.
          </p>
          <div className="grid flex-1 grid-cols-[0.75rem_minmax(0,1fr)] grid-rows-[auto_1fr_auto] gap-x-4 bg-fd-primary ps-4 pe-5 pt-7 pb-8 text-fd-primary-foreground [clip-path:polygon(0_0,100%_0,100%_100%,1.5rem_100%,0_calc(100%-1.5rem))] md:gap-x-6 md:pe-8 md:pt-9 md:pb-10 rtl:[clip-path:polygon(0_0,100%_0,100%_calc(100%-1.5rem),calc(100%-1.5rem)_100%,0_100%)]">
            {/* the spine: the count of what is inside and the name in bars, read upwards */}
            <p className="col-start-1 row-span-3 row-start-1 flex rotate-180 items-center gap-y-4 self-end font-mono text-[0.6875rem] leading-3 [writing-mode:vertical-rl]">
              <span>
                {plural(links.length, 'part')}
                {examples.length > 0 && ` ${plural(examples.length, 'example')}`}
              </span>
              <Barcode text={said} />
            </p>
            {letters ? (
              <div className="col-start-2 flex items-start">
                <svg
                  role="img"
                  aria-label={name}
                  viewBox={`0 ${ascender} ${letters.width + 1.25} ${drop + descenderEnd - ascender}`}
                  className="h-[calc(var(--u)*(var(--b)+8.25))] w-[calc(var(--u)*(var(--w)+1.25))] shrink-0 overflow-visible"
                >
                  <g fill="none" stroke="currentColor" strokeWidth={1} strokeLinejoin="miter">
                    {letters.paths.map((path) => (
                      <path
                        key={`${path.x} ${path.y}`}
                        d={path.d}
                        transform={`translate(${path.x} ${path.y})`}
                      />
                    ))}
                  </g>
                  <rect
                    x={letters.end + 1.25}
                    y={drop - 0.5}
                    width={letters.width - letters.end + 0.25}
                    height={1}
                    fill="currentColor"
                  />
                </svg>
                {/* the cursor after the name runs out to the fore-edge, where the first part's tab leaves */}
                <span
                  aria-hidden
                  className="-me-5 mt-[calc(var(--u)*(var(--b)+5.5))] h-(--u) min-w-[calc(var(--u)*3)] flex-1 bg-current md:-me-8"
                />
              </div>
            ) : (
              said && (
                <p className="col-start-2 text-[clamp(2.5rem,7cqw,5.5rem)] leading-none font-black tracking-[-0.03em] text-balance [overflow-wrap:anywhere] [font-stretch:125%]">
                  {name}
                </p>
              )
            )}
            {/* the pitch keeps together at the foot of the cover: a tall index adds its spare height above it */}
            <div className="col-start-2 row-start-3 pt-8">
              <h1 className="text-[1.75rem] leading-[1.05] font-extrabold tracking-[-0.02em] text-balance [font-stretch:125%] sm:text-[2.25rem] lg:text-[2.625rem]">
                {title}
              </h1>
              <p className="mt-5 max-w-[36rem] text-[1.0625rem] leading-relaxed text-pretty">
                {description}
              </p>
            </div>
          </div>
        </div>

        {/* The index: each part of the docs is a tab cut from the cover's fore-edge, pointing out. */}
        <nav
          aria-label="Documentation"
          // the first tab leaves on the cursor's line, its first line of text centred on it (the tab is clearly thicker than the
          // cursor), or else from the cover's top corner
          className={`pt-8 ${letters ? 'md:pt-[calc(2.75rem+var(--u)*(var(--b)+6))]' : 'md:pt-8'}`}
        >
          <ul className="flex flex-col gap-4">
            {links.map((link) => (
              <li key={link.href + link.title}>
                <Link
                  href={link.href}
                  className="group block outline-offset-2 focus-visible:outline-2 focus-visible:outline-fd-foreground"
                >
                  <span className="block w-fit max-w-full bg-fd-primary py-3 ps-4 pe-9 text-lg leading-6 font-bold text-fd-primary-foreground [clip-path:polygon(0_0,calc(100%-1.25rem)_0,100%_50%,calc(100%-1.25rem)_100%,0_100%)] [font-stretch:112.5%] md:-ms-px md:ps-[calc(1rem+1px)] md:pe-10 rtl:[clip-path:polygon(1.25rem_0,100%_0,100%_100%,1.25rem_100%,0_50%)]">
                    {link.title}
                  </span>
                  <span className="mt-1.5 block px-4 text-sm text-pretty md:pe-0">
                    {link.description}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {firstExample && (
          <section aria-label="Examples" className="mt-12 min-w-0 px-4 md:col-start-1 md:px-0">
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
          </section>
        )}
      </div>
    </div>
  );
}

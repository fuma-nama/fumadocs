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
  // the product's short name, one or two words: the picture draws its first letter
  name: 'Product',
  // what the product is for, in one line
  title: 'Say what your product is for in one line.',
  // one sentence on who it is for, and what they get from it
  description: 'Say who it is for, and what they get from it.',
  // the main parts of the docs, two to six, not every page: the first is where "Get started" goes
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
    {
      title: 'Name the last part',
      description: 'Say what the reader gets from it.',
      href: '/docs',
    },
  ],
  // optional: the product at work in code, one short example per tab. Leave empty when the product has no code
  examples: [] as { title: string; lang: string; code: string }[],
};

/*
 * The picture is a plotter program in the manner of Georg Nees' "Schotter" and Vera Molnár's
 * "(Des)Ordres": squares sit in order where the product's initial stands and tumble further from it.
 * It renders on the server and again in the browser, so it uses only arithmetic that every engine
 * rounds the same way: no Math.random, and rotations from rational points instead of sin and cos.
 */
const cols = 18;
const rows = 22;
const cell = 10;

// A 5 × 7 dot-matrix alphabet, one base-32 digit per row of five dots.
const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const glyphRows =
  'ehhvhhhuhhuhhuehgggheuhhhhhuvgguggvvggugggehgnhhfhhhvhhhe44444e72222ichikokihggggggvhrllhhhhhpljhhehhhhheuhhugggehhhliduhhukihfgge11uv444444hhhhhhehhhhha4hhhlllahha4ahhhhha444v1248gvehjlphe4c4444eeh1248vv2421he26aiv22vgu11he68guhhev124888ehhehheehhf12c';

/** the frame of a code block in tabs. The code block of the UI package doesn't detect tabs that the CLI copied into the project */
const inTabs = '-mx-px rounded-none bg-fd-secondary last:rounded-b-xl';

function random(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The dots of the name's first letter, 2 × 2 cells each, centred on the grid. A character
// outside the alphabet (or no name) orders a centred block instead.
function letterCells(name: string): [number, number][] {
  const initial = name.trim().normalize('NFD').charAt(0).toUpperCase();
  const index = initial ? glyphs.indexOf(initial) : -1;
  const cells: [number, number][] = [];
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 10; x++) {
      const dot =
        index === -1
          ? x >= 2 && x < 8 && y >= 3 && y < 11
          : (parseInt(glyphRows.charAt(index * 7 + (y >> 1)), 32) >> (4 - (x >> 1))) & 1;
      if (dot) cells.push([x + 4, y + 4]);
    }
  }
  return cells;
}

// A square of side `size` turned by the angle whose half-angle tangent is `u`.
function square(cx: number, cy: number, size: number, u = 0) {
  const r = size / 2;
  const cos = (1 - u * u) / (1 + u * u);
  const sin = (2 * u) / (1 + u * u);
  const corners: [number, number][] = [
    [-r, -r],
    [r, -r],
    [r, r],
    [-r, r],
  ];
  let d = '';
  for (const [x, y] of corners) {
    d += `${d ? 'L' : 'M'}${(cx + x * cos - y * sin).toFixed(2)} ${(cy + x * sin + y * cos).toFixed(2)}`;
  }
  return `${d}Z`;
}

function plot(name: string) {
  const letter = letterCells(name);
  const next = random(name);
  let field = '';
  let pen = '';
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cx = (x + 0.5) * cell;
      const cy = (y + 0.5) * cell;
      let nearest = Infinity;
      for (const [lx, ly] of letter) nearest = Math.min(nearest, (lx - x) ** 2 + (ly - y) ** 2);
      if (nearest === 0) {
        pen += square(cx, cy, cell) + square(cx, cy, cell * 0.7) + square(cx, cy, cell * 0.4);
        continue;
      }
      const t = Math.min(1, (Math.sqrt(nearest) - 0.5) / 5.5);
      const disorder = t * (0.8 + 0.2 * t);
      const u = (next() * 2 - 1) * 0.39 * disorder;
      const dx = (next() * 2 - 1) * 0.4 * cell * disorder;
      const dy = (next() * 2 - 1) * 0.4 * cell * disorder;
      field += square(cx + dx, cy + dy, cell, u);
    }
  }
  return { field, pen };
}

function Arrow() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 8h12M9.5 3.5 14 8l-4.5 4.5" />
    </svg>
  );
}

const motion = `
@keyframes open-plot { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 0 0); } }
.open-plot-field { animation: open-plot 1.6s cubic-bezier(0.4, 0, 0.6, 1) both; }
.open-plot-pen { animation: open-plot 0.9s cubic-bezier(0.4, 0, 0.6, 1) 1.3s both; }
@media (prefers-reduced-motion: reduce) { .open-plot-field, .open-plot-pen { animation: none; } }
`;

function Drawing() {
  const { field, pen } = plot(content.name);
  const layer = 'col-start-1 row-start-1 block size-full overflow-visible';

  return (
    <div
      aria-hidden
      className="grid w-full max-w-[30rem] sm:min-h-[calc(var(--drawing-w)/0.818)] sm:max-w-none min-[56rem]:row-span-3"
    >
      <style>{motion}</style>
      <svg
        viewBox={`0 0 ${cols * cell} ${rows * cell}`}
        preserveAspectRatio="xMidYMid slice"
        className={`${layer} open-plot-field text-fd-foreground`}
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
      >
        <path d={field} strokeWidth={1.1} strokeOpacity={0.72} vectorEffect="non-scaling-stroke" />
      </svg>
      <svg
        viewBox={`0 0 ${cols * cell} ${rows * cell}`}
        preserveAspectRatio="xMidYMid slice"
        className={`${layer} open-plot-pen text-fd-primary`}
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
      >
        <path d={pen} strokeWidth={1.1} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

function Examples() {
  const { examples } = content;
  const [first] = examples;
  if (!first) return null;
  const block = 'my-0 rounded-none border-fd-border shadow-none';

  if (examples.length === 1) {
    return (
      <DynamicCodeBlock
        lang={first.lang}
        code={first.code}
        codeblock={{ title: first.title, className: `${block} border` }}
      />
    );
  }

  return (
    <CodeBlockTabs
      defaultValue={first.title}
      className={`${block} bg-transparent [&_figure]:rounded-none!`}
    >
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
  );
}

export function HomePage() {
  const { links } = content;
  const [first] = links;
  const grid = 'grid gap-x-10 sm:grid-cols-[minmax(0,1fr)_var(--drawing-w)]';

  return (
    <main className="mx-auto flex w-full max-w-(--fd-layout-width) flex-1 flex-col gap-20 px-4 pt-10 pb-24 sm:[--drawing-w:max(16rem,min(calc((100svh-22rem)*0.818),46vw))] min-[56rem]:[--drawing-w:max(16rem,min(calc((100svh-11rem)*0.818),46vw,34rem))] md:pt-12">
      {/* the text starts on the top edge of the drawing, and the links end on its bottom edge */}
      <section
        className={`${grid} gap-y-12 sm:gap-y-10 min-[56rem]:grid-rows-[auto_1fr_auto] min-[56rem]:gap-y-6`}
      >
        <div className="flex min-w-0 flex-col items-start gap-5">
          <h1 className="max-w-[22ch] text-[clamp(1.875rem,3.2vw,2.75rem)] leading-[1.18] font-light text-balance break-words [text-box:trim-start_cap_alphabetic]">
            {content.title}
          </h1>
          <p className="max-w-[44ch] font-mono text-sm leading-[1.75] text-fd-muted-foreground text-pretty">
            {content.description}
          </p>
          <Link
            href={first?.href ?? '/docs'}
            className="group mt-3 inline-flex h-10 sm:max-[56rem]:mt-auto items-center gap-3 border border-fd-primary ps-4 pe-3 text-sm text-fd-primary transition-colors hover:bg-fd-primary hover:text-fd-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
          >
            Get started
            <Arrow />
          </Link>
        </div>
        <Drawing />
        <nav
          aria-label="Main parts of the docs"
          className={`grid gap-x-10 gap-y-6 sm:col-span-full ${links.length > 4 ? 'sm:grid-cols-3' : 'sm:grid-cols-subgrid'} min-[56rem]:col-span-1 min-[56rem]:row-start-3 min-[56rem]:grid-cols-2 min-[56rem]:gap-x-8 ${links.length > 2 && links.length !== 4 ? 'xl:grid-cols-3' : ''}`}
        >
          {links.map((link) => (
            <Link
              key={link.title}
              href={link.href}
              className="group flex flex-col gap-1.5 border-t border-fd-foreground/30 pt-3 outline-none hover:border-fd-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fd-primary"
            >
              <span className="text-[1.0625rem] text-balance break-words group-hover:text-fd-primary">
                {link.title}
              </span>
              <span className="text-sm leading-relaxed text-fd-muted-foreground text-pretty break-words [text-box:trim-end_cap_alphabetic]">
                {link.description}
              </span>
            </Link>
          ))}
        </nav>
      </section>

      {content.examples.length > 0 && (
        <section aria-label="Examples" className={grid}>
          <div className="col-span-full min-w-0 lg:col-span-1">
            <Examples />
          </div>
        </section>
      )}
    </main>
  );
}

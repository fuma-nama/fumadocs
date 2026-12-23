import {
  CodeBlockTab,
  CodeBlockTabs,
  CodeBlockTabsList,
  CodeBlockTabsTrigger,
} from 'fumadocs-ui/components/codeblock';
import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';

export interface Image {
  /** a path in `public/`, or a URL */
  src: string;
  /** the same image in the dark theme */
  dark?: string;
  /** what the image shows, for readers who can't see it */
  alt: string;
  /** the size of the file in pixels */
  width: number;
  height: number;
}

export interface Snippet {
  /** the file, or what it is, like `Terminal` or `Response` */
  title: string;
  lang: string;
  code: string;
}

export interface Example extends Snippet {
  /** what the code gives: the output of a command, the response of a request, the value of a call */
  output?: Snippet;
  /** some text of the one line to mark, in the code or the output */
  mark?: string;
}

/** What a picture shows. Each kind is drawn from its data, on a set of its own. */
export type Graphic =
  /** a screen of the product */
  | ({ kind: 'image' } & Image)
  /** code, a command or a request, with what it gives */
  | ({ kind: 'code' } & Example)
  /** the files the product reads or makes, folders first, and `mark` for the path to point at */
  | { kind: 'files'; files: { path: string; description?: string }[]; mark?: string }
  /** one measure of the product, the first bar, beside what readers compare it with */
  | { kind: 'chart'; caption: string; bars: { label: string; value: number; display: string }[] }
  /** the way from the first step to the result, two to five steps */
  | { kind: 'steps'; steps: { title: string; description?: string }[] }
  /** what the product consists of or works with, three to twelve parts */
  | { kind: 'parts'; parts: { title: string; description?: string }[] };

const beam = '-inset-y-[30%] -left-[6%] right-[2%] rotate-9 skew-x-[-26deg]';
// what the sun shines through. Neighbours get another one and another angle, so that two pictures of one kind don't look alike
const lights = [
  // a window with bars
  `${beam} bg-[repeating-linear-gradient(90deg,white_0_31%,transparent_31%_34.5%)] mask-[repeating-linear-gradient(black_0_29.6%,transparent_30.1%_32%,black_32.5%)]`,
  // a spotlight
  '-inset-4 bg-[radial-gradient(60%_78%_at_42%_42%,white_55%,transparent)]',
  // blinds
  `${beam} bg-[repeating-linear-gradient(white_0_2.5rem,transparent_2.6rem_4rem)] mask-r-from-72% mask-r-to-73%`,
  // a door
  `${beam} bg-[linear-gradient(90deg,transparent_18%,white_18.5%_82%,transparent_82.5%)]`,
];

/** a wall with the sun on it. What stands in front of the light is `relative` */
export function Wall({
  brand = false,
  light = 0,
  className,
  children,
  ...props
}: ComponentProps<'div'> & { brand?: boolean; light?: number }) {
  return (
    <div
      className={`relative isolate overflow-hidden bg-[radial-gradient(120%_110%_at_100%_100%,rgb(0_0_0/0.32),transparent_65%),radial-gradient(90%_90%_at_0%_0%,rgb(255_255_255/0.4),transparent_75%)] dark:bg-[radial-gradient(120%_110%_at_100%_100%,rgb(0_0_0/0.55),transparent_70%)] ${brand ? 'bg-fd-primary dark:bg-[color-mix(in_oklab,var(--color-fd-primary)_46%,black)]' : 'bg-wall'} ${className}`}
      {...props}
    >
      <div
        aria-hidden
        // overlay would shift the hue of the brand
        className={`pointer-events-none absolute blur-[3px] ${brand ? 'opacity-50 mix-blend-soft-light' : 'opacity-62 mix-blend-overlay dark:opacity-50'} ${lights[light % lights.length]}`}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-grain opacity-45 mix-blend-overlay"
      />
      {children}
    </div>
  );
}

/** A photograph of the graphic: phones print it to the edges of the screen. */
export function Stage({ graphic, index }: { graphic: Graphic; index: number }) {
  // text needs the width of a phone, so objects lie flat there
  const posed = graphic.kind !== 'image' && graphic.kind !== 'steps';
  return (
    <Wall
      light={index}
      className={`@container grid max-sm:-mx-(--gutter) sm:rounded-3xl lg:min-h-112 ${graphic.kind === 'steps' ? 'content-end' : 'content-center'}`}
    >
      <div
        className={`relative min-w-0 ${graphic.kind === 'steps' ? 'px-[max(1rem,4cqi)] pt-[max(2.5rem,5cqi)]' : 'px-[max(1rem,7cqi)] py-[max(2.5rem,8cqi)]'} ${
          posed
            ? index % 2
              ? '@xl:transform-[perspective(90rem)_rotateX(24deg)_rotateZ(5deg)]'
              : '@xl:transform-[perspective(90rem)_rotateX(24deg)_rotateZ(-6deg)]'
            : ''
        }`}
      >
        {draw(graphic)}
      </div>
    </Wall>
  );
}

function draw(graphic: Graphic) {
  switch (graphic.kind) {
    case 'image':
      return <Screen {...graphic} />;
    case 'code':
      return <Code {...graphic} />;
    case 'files':
      return <Files {...graphic} />;
    case 'chart':
      return <Chart {...graphic} />;
    case 'steps':
      return <Steps {...graphic} />;
    case 'parts':
      return <Parts {...graphic} />;
  }
}

/** How the first screen is composed: where the text is, what the wall is and how the product stands on it. */
export type Layout = 'split' | 'wide' | 'poster';

/** The first screen: the text beside the product itself, a screen of it, or its code. */
export function Hero({
  layout,
  name,
  image,
  demo,
  examples,
  children,
}: {
  layout: Layout;
  name: string;
  image?: Image;
  demo?: ReactNode;
  examples: Example[];
  /** the text */
  children: ReactNode;
}) {
  // the name at a font size of 100, estimated here and set exactly by `textLength`
  let width = 0;
  for (const char of name) {
    if (/[ijlI.,:;'| -]/.test(char)) width += 23;
    else if (/[ftr()/]/.test(char)) width += 34;
    else if (/[mwMW]/.test(char)) width += 82;
    else if (/[A-Z]/.test(char)) width += 62;
    else width += char > '\u2e80' ? 100 : 51;
  }
  // Chinese characters fill the whole height of a line, so they are set smaller
  const size = /[\u2e80-\uffff]/.test(name) ? 80 : 100;
  width *= size / 100;
  const lettering = name && (
    <svg
      aria-hidden
      direction="ltr"
      viewBox={`0 0 ${width} 70`}
      className={`h-(--name) w-auto justify-self-start overflow-visible ${layout === 'split' ? 'fill-fd-primary-foreground/88 dark:fill-fd-primary/88' : 'col-span-full fill-fd-primary'}`}
    >
      <text
        // a letter that begins with a stem stands further from its left edge
        x={/^[BDEFHIKLMNPRUbhiklmnpru]/.test(name) ? -5.5 : -1.5}
        y="70"
        textLength={width}
        lengthAdjust="spacingAndGlyphs"
        fontSize={size}
        className="font-sans font-extrabold"
      >
        {name}
      </text>
    </svg>
  );
  const product = demo ? (
    <div className="mx-auto max-w-3xl rounded-2xl bg-slab p-2 shadow-slab">
      <div className="overflow-hidden rounded-lg bg-fd-background">{demo}</div>
    </div>
  ) : image ? (
    <Screen
      {...image}
      className={
        layout === 'split'
          ? 'lg:w-[min(100%,calc((var(--stage)-2*var(--pad)-var(--name)*0.86)*var(--ratio)))]'
          : ''
      }
    />
  ) : (
    <Examples examples={examples} />
  );
  const style = {
    '--name-ratio': width / 70,
    '--ratio': image && image.width / image.height,
    // how far letters like g and Chinese characters reach below the line
    '--foot': /[gjpqy\u2e80-\uffff]/.test(name) ? 0.3 : 0,
  } as CSSProperties;

  // the text on a wall as wide as the page, and the product in front of its lower edge
  if (layout === 'wide')
    return (
      <section className="relative isolate grid gap-x-16 gap-y-12 px-(--gutter) pt-12 [--brand:var(--color-fd-primary)] [--ink:var(--color-fd-primary-foreground)] lg:grid-cols-[minmax(0,1fr)_25rem] lg:pt-20">
        <div className="absolute inset-0 -z-10 grid">
          <Wall
            brand
            light={3}
            className="bg-none! dark:bg-[color-mix(in_oklab,var(--color-fd-primary)_20%,var(--color-fd-background))]! *:first:opacity-25 *:first:mask-[linear-gradient(transparent_40%,black_75%)]"
          />
        </div>
        <div className="contents text-fd-foreground not-dark:[--color-fd-foreground:var(--ink)] [--color-fd-muted-foreground:var(--color-fd-foreground)] not-dark:[--color-fd-primary-foreground:var(--brand)] not-dark:[--color-fd-primary:var(--ink)]">
          {children}
        </div>
        <div className="relative col-span-full min-w-0 before:absolute before:-inset-x-(--gutter) before:bottom-0 before:-z-10 before:h-[min(35%,10rem)] before:bg-fd-background">
          {product}
        </div>
      </section>
    );

  // the name across the page, over the text and the product
  if (layout === 'poster')
    return (
      <section
        style={style}
        className="relative isolate grid content-start gap-x-16 px-(--gutter) pt-8 [--name:min(calc((100cqi-2*var(--gutter))/var(--name-ratio)),27svh,20rem)] lg:min-h-(--stage) lg:grid-cols-[28rem_minmax(0,1fr)]"
      >
        <div className="absolute inset-0 -z-10 grid mask-b-from-40% [--color-wall:color-mix(in_oklab,var(--color-fd-foreground)_12%,var(--color-fd-background))]">
          <Wall light={2} />
        </div>
        {lettering}
        <div className="pt-[calc(var(--name)*var(--foot)+2.5rem)] pb-10 [--color-fd-muted-foreground:var(--color-fd-foreground)]">
          {children}
        </div>
        <div className="min-w-0 lg:-mt-[calc(var(--name)*0.14)]">{product}</div>
      </section>
    );

  return (
    <section className="grid lg:min-h-(--stage) lg:grid-cols-[calc(var(--gutter)+25rem)_minmax(0,1fr)] xl:grid-cols-[calc(var(--gutter)+30rem)_minmax(0,1fr)]">
      <div className="grid content-center px-(--gutter) py-10 lg:pe-10 xl:pe-14">{children}</div>
      <Wall
        brand
        style={style}
        className="@container grid content-center [--pad:clamp(1rem,5cqi,4rem)]"
      >
        <div className="grid px-(--pad) py-[max(2.5rem,var(--pad))] [--name:min(calc((100cqi-2*var(--pad))/var(--name-ratio)),24svh,14rem)]">
          {lettering}
          <div className="relative -mt-[calc(var(--name)*0.14)] min-w-0">{product}</div>
        </div>
      </Wall>
    </section>
  );
}

function Screen({ src, dark, alt, width, height, className = '' }: Image & { className?: string }) {
  const image = 'h-auto w-full rounded-lg';
  return (
    <div
      // a tall image, like the screen of a phone, keeps to the height of a wide one
      style={{ maxWidth: width < height ? `${Math.round((width / height) * 44)}rem` : undefined }}
      className={`mx-auto rounded-2xl bg-slab p-2 shadow-slab ${className}`}
    >
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={dark ? `${image} dark:hidden` : image}
      />
      {dark && (
        <img
          src={dark}
          alt={alt}
          width={width}
          height={height}
          className={`${image} hidden dark:block`}
        />
      )}
    </div>
  );
}

export function Examples({ examples }: { examples: Example[] }) {
  const [first] = examples;
  if (!first) return null;
  if (examples.length === 1) return <Code {...first} />;
  return (
    <CodeBlockTabs defaultValue={first.title} className="my-0 rounded-none border-0 bg-transparent">
      <CodeBlockTabsList className="rounded-t-xl border-b bg-slab shadow-slab">
        {examples.map((example) => (
          <CodeBlockTabsTrigger key={example.title} value={example.title}>
            {example.title}
          </CodeBlockTabsTrigger>
        ))}
      </CodeBlockTabsList>
      {examples.map((example) => (
        <CodeBlockTab key={example.title} value={example.title}>
          <Code {...example} tabbed />
        </CodeBlockTab>
      ))}
    </CodeBlockTabs>
  );
}

function Code({ output, mark, tabbed, ...code }: Example & { tabbed?: boolean }) {
  return (
    <div className="grid gap-4">
      <Sheet {...code} mark={mark} tabbed={tabbed} />
      {output && (
        <div className="min-w-0 @lg:ms-[14%]">
          <Sheet {...output} mark={mark} />
        </div>
      )}
    </div>
  );
}

function Sheet({
  title,
  lang,
  code,
  mark,
  tabbed,
}: Snippet & {
  mark?: string;
  /** the tab above it has the title */
  tabbed?: boolean;
}) {
  let columns = 0;
  let marked = -1;
  code.split('\n').forEach((line, i) => {
    columns = Math.max(columns, line.length);
    if (mark && marked === -1 && line.includes(mark)) marked = i;
  });

  return (
    <div
      style={
        {
          '--columns': columns + 4,
          '--top': `calc(${tabbed ? 0.875 : 3.3125}rem + ${marked} * 1.6 * var(--code))`,
        } as CSSProperties
      }
      // the longest line sets the size of the code, a mono character is 0.6em wide
      className={`@container relative bg-slab shadow-slab [--code:clamp(0.75rem,calc(100cqi/var(--columns)/0.6),0.9375rem)] ${tabbed ? 'rounded-b-xl' : 'rounded-xl'}`}
    >
      {marked !== -1 && (
        <div
          aria-hidden
          className="absolute inset-x-0 top-(--top) h-[calc(1.6*var(--code))] border-l-3 border-fd-primary bg-fd-primary/15"
        />
      )}
      <DynamicCodeBlock
        lang={lang}
        code={code}
        codeblock={{
          title: tabbed ? undefined : title,
          className: 'my-0 rounded-xl border-0 bg-transparent',
          viewportProps: { className: 'max-h-none text-(length:--code) leading-[1.6]' },
        }}
      />
    </div>
  );
}

/** a drawer of index cards, each path on the edge of its card */
function Files({ files, mark }: Extract<Graphic, { kind: 'files' }>) {
  return (
    <ul>
      {files.map(({ path, description }) => {
        const parts = path.replace(/\/$/, '').split('/');
        return (
          <li
            key={path}
            style={{ marginInlineStart: `${(parts.length - 1) * 1.5}rem` }}
            className={`flex min-h-15 flex-wrap items-baseline gap-x-4 rounded-t-xl px-4 pt-3 pb-5 shadow-card not-first:-mt-3 last:rounded-b-xl ${path === mark ? 'bg-fd-primary text-fd-primary-foreground' : 'bg-slab'}`}
          >
            <span className="font-mono text-sm wrap-anywhere" dir="ltr">
              {parts.at(-1)}
              {path.endsWith('/') && '/'}
            </span>
            {description && (
              <span className="ms-auto text-end text-[0.8125rem] leading-snug opacity-80">
                {description}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** bars that lie on the set, with their labels printed on it */
function Chart({ caption, bars }: Extract<Graphic, { kind: 'chart' }>) {
  let max = 0;
  let digits = 0;
  for (const bar of bars) {
    max = Math.max(max, bar.value);
    digits = Math.max(digits, bar.display.length);
  }
  return (
    <figure>
      <dl style={{ '--digits': digits } as CSSProperties} className="grid gap-5">
        {bars.map((bar, i) => (
          <div key={bar.label}>
            <dt className="mb-1.5 font-medium">{bar.label}</dt>
            <dd className="flex items-center gap-4">
              <span
                aria-hidden
                style={{ '--size': max > 0 ? bar.value / max : 0 } as CSSProperties}
                className={`w-[max(0.5rem,calc((100%-1rem-var(--digits)*0.9rem)*var(--size)))] rounded-[3px] shadow-slab ${bars.length > 3 ? 'h-10' : 'h-15'} ${i === 0 ? 'bg-fd-primary' : 'bg-slab'}`}
              />
              <span className="text-2xl leading-none font-semibold tracking-[-0.02em] whitespace-nowrap tabular-nums">
                {bar.display}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <figcaption className="mt-7 font-mono text-xs">{caption}</figcaption>
    </figure>
  );
}

/** a flight of stairs that starts at the edge of the picture and leads up to the result */
function Steps({ steps }: Extract<Graphic, { kind: 'steps' }>) {
  return (
    <ol className="flex flex-col @3xl:flex-row @3xl:items-end">
      {steps.map((step, i) => (
        <li
          key={step.title}
          style={{ '--step': i, '--left': steps.length - 1 - i } as CSSProperties}
          className={`relative rounded-t-xl px-4 pt-4 pb-7 shadow-card @max-3xl:me-[calc(var(--left)*1rem)] @max-3xl:not-first:-mt-3 @3xl:min-h-[calc(9rem+var(--step)*3.5rem)] @3xl:min-w-0 @3xl:flex-1 @3xl:p-6 ${i === steps.length - 1 ? 'bg-fd-primary text-fd-primary-foreground' : 'bg-slab'}`}
        >
          <span className="block text-lg leading-snug font-medium @3xl:text-xl">{step.title}</span>
          {step.description && (
            <span className="mt-1.5 block text-[0.9375rem] leading-normal text-pretty">
              {step.description}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** a tray of caps */
function Parts({ parts }: Extract<Graphic, { kind: 'parts' }>) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 rounded-3xl bg-slab p-4 shadow-slab @2xl:auto-rows-[minmax(5.5rem,auto)] @2xl:grid-cols-3">
      {parts.map((part) => (
        <li key={part.title} className="min-w-0 rounded-xl bg-slab p-3.5 shadow-cap">
          <span className="block leading-snug font-medium wrap-anywhere">{part.title}</span>
          {part.description && (
            <span className="mt-0.5 block text-[0.8125rem] leading-snug wrap-anywhere opacity-80">
              {part.description}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

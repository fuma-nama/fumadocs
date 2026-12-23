import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';

interface Snippet {
  /** the file, or what it is, like `Terminal` or `Response` */
  title: string;
  lang: string;
  code: string;
}

/** The product itself, on the first screen or in a section. */
export type Product =
  /** a component of the product that works in the page. The frame has the background, so it needs no margin or shadow */
  | { kind: 'demo'; demo: ReactNode }
  /** a screenshot, cropped to the window */
  | {
      kind: 'image';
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
  /** code, a command or a request, up to 15 lines of 60 characters. It is complete, so that it runs when the reader copies it */
  | ({
      kind: 'code';
      /** what the code really gives, from an example project of the product. Cut it to the lines that show the claim, up to 8 of 45 characters */
      output?: Snippet;
      /** some text of the line to mark: the first line with it, in the code and in the output */
      mark?: string;
    } & Snippet);

/** What a section shows. */
export type Graphic =
  | Product
  /** a benchmark that the product publishes: its own bar first, then what readers compare it with */
  | { kind: 'chart'; caption: string; bars: { label: string; value: number; display: string }[] }
  /** six names that a reader looks for, like the platforms it runs on, with two to four words each. For one section at most */
  | { kind: 'parts'; parts: { title: string; description?: string }[] };

const beam = '-inset-y-[30%] -left-[6%] right-[2%] rotate-9 skew-x-[-26deg]';
// what the sun shines through, another one for each picture
const lights = [
  // a window with bars
  `${beam} bg-[repeating-linear-gradient(90deg,white_0_31%,transparent_31%_34.5%)] mask-[repeating-linear-gradient(black_0_29.6%,transparent_30.1%_32%,black_32.5%)]`,
  // blinds
  `${beam} bg-[repeating-linear-gradient(white_0_2.5rem,transparent_2.6rem_4rem)] mask-r-from-72% mask-r-to-73%`,
  // a door
  `${beam} bg-[linear-gradient(90deg,transparent_18%,white_18.5%_82%,transparent_82.5%)]`,
];

/** a wall with the sun on it. What stands in front of the light is `relative` */
function Wall({
  brand = false,
  light = 0,
  className,
  children,
  ...props
}: ComponentProps<'div'> & { brand?: boolean; light?: number }) {
  return (
    <div
      className={`relative isolate overflow-hidden bg-shade ${brand ? 'bg-wall-brand' : 'bg-wall'} ${className}`}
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
  // code and data are objects on the set, which turn to the reader under the pointer. Text needs the width of a phone,
  // so they lie flat there
  const posed = graphic.kind !== 'image' && graphic.kind !== 'demo';
  return (
    <Wall
      light={index + 1}
      className="group @container grid content-center max-sm:-mx-(--gutter) sm:rounded-3xl lg:min-h-112"
    >
      <div
        className={`relative min-w-0 px-[max(1rem,7cqi)] py-[max(2.5rem,8cqi)] ${
          posed
            ? `transition-transform duration-500 ease-out group-focus-within:transform-none group-hover:transform-none motion-reduce:transition-none ${
                index % 2
                  ? '@xl:transform-[perspective(90rem)_rotateX(20deg)_rotateZ(4deg)]'
                  : '@xl:transform-[perspective(90rem)_rotateX(20deg)_rotateZ(-4deg)]'
              }`
            : ''
        }`}
      >
        <Draw {...graphic} />
      </div>
    </Wall>
  );
}

function Draw(graphic: Graphic) {
  switch (graphic.kind) {
    case 'demo':
      return (
        <div className="mx-auto w-3xl max-w-full overflow-hidden rounded-xl bg-fd-background shadow-slab">
          {graphic.demo}
        </div>
      );
    case 'image':
      return <Screen {...graphic} />;
    case 'code':
      return <Code {...graphic} />;
    case 'chart':
      return <Chart {...graphic} />;
    case 'parts':
      return <Parts {...graphic} />;
  }
}

/** How the first screen is composed: where the text is, what the wall is and how the product stands on it. */
export type Layout = 'split' | 'wide' | 'poster';

/** The first screen: the text and the product. */
export function Hero({
  layout,
  name,
  product,
  children,
}: {
  layout: Layout;
  name: string;
  product: Product;
  /** the text */
  children: ReactNode;
}) {
  // the text on a wall as wide as the page, and the product in front of its lower edge
  if (layout === 'wide')
    return (
      <section className="relative isolate grid gap-y-7 px-(--gutter) pt-12 [--brand:var(--color-fd-primary)] [--ink:var(--color-fd-primary-foreground)] *:min-w-0 lg:pt-20">
        <Wall
          brand
          light={2}
          // no light behind the text
          className="absolute! inset-x-0 top-0 bottom-[min(18%,10rem)] -z-10 bg-none! *:first:mask-t-from-30% *:first:mask-t-to-70%"
        />
        <div className="contents text-(--ink) not-dark:[--color-fd-primary-foreground:var(--brand)] not-dark:[--color-fd-primary:var(--ink)] dark:text-fd-foreground">
          {children}
        </div>
        <div className="mt-5 lg:mt-9">
          <Draw {...product} />
        </div>
      </section>
    );

  // letters of other scripts are up to an em wide, and higher than capitals
  const other = /[^\x20-\x7e]/.test(name);
  let letter = 0.66;
  if (other) letter = 1;
  else if (name === name.toUpperCase()) letter = 0.8;
  const lettering = (
    <div aria-hidden className="@container col-span-full">
      <div
        style={{ '--width': [...name].length * letter } as CSSProperties}
        // a line as high as the capitals
        className={`text-[length:min(calc(100cqi/var(--width)),34svh,18rem)] -ms-[0.02em] leading-[0.7] font-extrabold tracking-[-0.03em] whitespace-nowrap ${other ? 'pt-[0.16em]' : ''} ${layout === 'split' ? '-mb-[0.1em] text-wall-ink' : 'text-fd-primary'} ${layout === 'poster' && (other || /[gjpqy]/.test(name)) ? 'pb-[0.22em]' : ''}`}
      >
        {name}
      </div>
    </div>
  );

  // the name across the page, over the text and the code
  if (layout === 'poster')
    return (
      <section className="relative isolate grid gap-x-16 gap-y-10 px-(--gutter) pt-10 *:min-w-0 lg:grid-cols-[26rem_1fr]">
        <Wall light={1} className="absolute! inset-0 -z-10 mask-b-from-40% opacity-40" />
        {lettering}
        <div className="grid content-start gap-7">{children}</div>
        <Draw {...product} />
      </section>
    );

  // the name stands behind the product, and is as wide as it: the box takes its width from the product alone
  return (
    <section className="grid lg:min-h-[max(32rem,min(calc(100svh-3.5rem),60rem))] lg:grid-cols-[calc(var(--gutter)+25rem)_1fr] xl:grid-cols-[calc(var(--gutter)+30rem)_1fr]">
      <div className="grid content-center gap-7 px-(--gutter) py-10 lg:pe-10 xl:pe-14">
        {children}
      </div>
      <Wall
        brand
        className="grid min-w-0 grid-cols-1 content-center px-[clamp(1rem,5cqi,4rem)] py-[clamp(2.5rem,5cqi,4rem)]"
      >
        <div className="relative mx-auto w-fit max-w-full">
          {lettering}
          <div className="relative">
            <Draw {...product} />
          </div>
        </div>
      </Wall>
    </section>
  );
}

function Screen({ src, dark, alt, width, height }: Extract<Product, { kind: 'image' }>) {
  // phones show the left side of a large screenshot at a readable size, and scroll to the rest
  let className = 'h-auto max-w-full';
  if (width < height) className += ' max-h-[min(64svh,32rem)] w-auto';
  else if (width >= 1600) className += ' max-sm:w-240 max-sm:max-w-none';
  return (
    <div className="mx-auto w-fit max-w-full overflow-x-auto rounded-xl shadow-slab">
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={`${className} ${dark ? 'dark:hidden' : ''}`}
      />
      {dark && (
        <img
          src={dark}
          alt={alt}
          width={width}
          height={height}
          className={`${className} not-dark:hidden`}
        />
      )}
    </div>
  );
}

function Code({ output, mark, ...code }: Extract<Product, { kind: 'code' }>) {
  return (
    <div className="grid gap-4 *:min-w-0">
      <Sheet {...code} mark={mark} />
      {output && (
        <div className="@lg:ms-[14%]">
          <Sheet {...output} mark={mark} />
        </div>
      )}
    </div>
  );
}

function Sheet({ title, lang, code, mark }: Snippet & { mark?: string }) {
  const at = mark ? code.indexOf(mark) : -1;
  return (
    <DynamicCodeBlock
      lang={lang}
      code={code}
      codeblock={{
        title,
        className: 'my-0 rounded-xl border-0 bg-slab shadow-slab',
        viewportProps: {
          className: `max-h-100 text-xs leading-[1.6] @md:text-sm @3xl:text-[0.9375rem] ${at === -1 ? '' : 'bg-mark'}`,
          style: { '--line': code.slice(0, at).split('\n').length - 1 } as CSSProperties,
        },
      }}
    />
  );
}

/** bars that lie on the set, with their labels printed on it */
function Chart({ caption, bars }: Extract<Graphic, { kind: 'chart' }>) {
  const max = Math.max(...bars.map((bar) => bar.value));
  // the same room for each number, so that the bars stay in proportion
  const digits = Math.max(...bars.map((bar) => bar.display.length));
  return (
    <figure>
      <dl className="grid gap-5">
        {bars.map((bar, i) => (
          <div key={bar.label}>
            <dt className="mb-1.5 font-medium">{bar.label}</dt>
            <dd className="flex items-center gap-4 text-2xl leading-none font-semibold tracking-tight whitespace-nowrap tabular-nums">
              <span
                aria-hidden
                style={{ width: `calc((100% - ${digits}ch - 1rem) * ${bar.value / max})` }}
                className={`h-12 min-w-2 shrink-0 rounded-[3px] shadow-slab ${i === 0 ? 'bg-fd-primary' : 'bg-slab'}`}
              />
              {bar.display}
            </dd>
          </div>
        ))}
      </dl>
      <figcaption className="mt-7 text-sm">{caption}</figcaption>
    </figure>
  );
}

/** a tray of caps */
function Parts({ parts }: Extract<Graphic, { kind: 'parts' }>) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 rounded-3xl bg-slab p-3 shadow-slab @2xl:auto-rows-[minmax(5.5rem,auto)] @2xl:grid-cols-3 @2xl:p-4">
      {parts.map((part) => (
        <li key={part.title} className="min-w-0 rounded-xl p-3 shadow-cap @2xl:p-3.5">
          <span className="block text-sm leading-snug font-medium wrap-anywhere @md:text-base">
            {part.title}
          </span>
          {part.description && (
            <span className="mt-0.5 block text-[0.8125rem] leading-snug opacity-80 *:wrap-anywhere *:whitespace-normal">
              <Text>{part.description}</Text>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** text with code in backticks */
export function Text({ children }: { children: string }) {
  return children.split('`').map((part, i) =>
    i % 2 ? (
      <code key={i} className="text-[0.9em] whitespace-nowrap">
        {part}
      </code>
    ) : (
      part
    ),
  );
}

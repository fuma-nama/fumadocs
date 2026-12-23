import Link from 'fumadocs-core/link';
import { CodeBlock, Pre } from 'fumadocs-ui/components/codeblock';
import type { CSSProperties, ReactNode } from 'react';
import {
  type Example,
  Examples,
  type Graphic,
  Hero,
  type Image,
  type Layout,
  Stage,
  Wall,
} from './home-graphics';

interface Content {
  name: string;
  title: string;
  description: string;
  install?: string;
  image?: Image;
  demo?: ReactNode;
  examples: Example[];
  links: { title: string; description: string; href: string }[];
  sections: {
    title: string;
    description?: string;
    facts?: { value: string; label: string }[];
    link?: { title: string; href: string };
    graphic?: Graphic;
  }[];
}

// The text of the home page. Change it for your product, the design works as it is.
export const content: Content = {
  // the product's name as people write it: it stands large on the first screen, except above a wide screenshot
  name: 'Product',
  // what the product is for, in one line
  title: 'Say what your product is for in one line.',
  // one or two sentences on who it is for, and what they get from it
  description: 'Say who it is for, and what they get from it.',
  // optional: the command that installs or starts the product
  install: 'npm install product',
  // the first picture. A product with an interface takes a real screenshot of its main screen, 1600px wide or
  // more, with `{ src, dark, alt, width, height }`. Leave it out for a library, a CLI or an API: `examples` stands there
  image: undefined,
  // the product itself in place of the image, when it runs in a browser: a component like `<Demo />`, which gets a frame
  demo: undefined,
  // the product at work in code: one short example per tab, with its real output. It is the first picture without an
  // `image` or a `demo`, and closes the page with one. Leave it empty when the product has no code
  examples: [
    {
      title: 'example.ts',
      lang: 'ts',
      code: `import { create } from 'product';\n\nconst result = await create({ name: 'example' });`,
      output: { title: 'Output', lang: 'json', code: `{ "name": "example", "ready": true }` },
    },
  ],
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
    { title: 'Name another part', description: 'Say what the reader gets from it.', href: '/docs' },
  ],
  // two to six reasons to use the product, the strongest first. `title` is one claim in a short sentence, `graphic`
  // proves it with real material of the product, and `description` adds what the graphic can't show. `facts` are up to
  // three numbers from the docs that back the claim. Use a different kind of graphic for each section, the kinds are
  // described at `Graphic` in `home-graphics.tsx`: image, code, files, chart, steps and parts
  sections: [
    {
      title: 'Say why the product is good in one claim.',
      description: 'Say what the claim means for the reader.',
      graphic: {
        kind: 'code',
        title: 'Terminal',
        lang: 'bash',
        code: 'npx product build',
        output: { title: 'Output', lang: 'text', code: 'Built 12 pages in 0.4s' },
        mark: '0.4s',
      },
    },
    {
      title: 'Say how the reader gets a result.',
      graphic: {
        kind: 'steps',
        steps: [
          { title: 'Name the first step', description: 'Say what the reader does.' },
          { title: 'Name the next step', description: 'Say what the reader does.' },
          { title: 'Name the result', description: 'Say what the reader has now.' },
        ],
      },
    },
  ],
};

// the product decides how the first screen is composed: a demo or a tall screenshot stands beside the text, a wide
// screenshot under it, and code under the name
const layout: Layout =
  content.demo || (content.image && content.image.width < content.image.height)
    ? 'split'
    : content.image
      ? 'wide'
      : 'poster';

const serif = 'font-(family-name:--font-display) leading-[1.05] font-semibold tracking-[-0.012em]';
// what follows from the first screen, so that two sites don't look alike below it either: the side and the light
// that the sections `start` with, the rows of links, the voice of the titles and the color of the walls
const looks = {
  split: { start: 0, row: 'py-1.5', title: `${serif} [--title:3rem]`, page: '' },
  wide: {
    start: 2,
    row: 'border-t border-fd-foreground/20 py-2.5',
    title: `${serif} [--title:4.75rem]`,
    page: '',
  },
  poster: {
    start: 1,
    row: 'border-t border-fd-foreground/20 py-2.5',
    title: 'leading-[1.08] font-bold tracking-[-0.03em] [--title:2.5rem]',
    page: '[--color-wall:color-mix(in_oklab,var(--color-fd-primary)_42%,var(--color-fd-background))] dark:[--color-wall:color-mix(in_oklab,var(--color-fd-primary)_20%,var(--color-fd-background))]',
  },
};

export function HomePage() {
  const { name, title, description, install, image, demo, links, examples, sections } = content;
  const { start, page, row } = looks[layout];
  const [first] = links;
  const actions = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3">
      <Go href={first?.href ?? '/docs'}>Get started</Go>
      {install && (
        <CodeBlock
          className="my-0 max-w-full min-w-0 rounded-[2px] border-0 bg-fd-foreground/10 *:first:top-1 *:first:right-1"
          viewportProps={{
            // the command ends before the copy button, also when it scrolls
            className: 'me-7 flex h-8 items-center py-0',
            style: { '--padding-right': '0.5rem' } as CSSProperties,
          }}
        >
          <Pre>
            <code>
              <span className="line">{install}</span>
            </code>
          </Pre>
        </CodeBlock>
      )}
    </div>
  );
  const pages = (
    <nav
      aria-label="Documentation"
      className="-my-1.5 grid grid-cols-[fit-content(40%)_minmax(0,1fr)] gap-x-6 text-[0.8125rem] leading-5"
    >
      {links.map((link) => (
        <Link
          key={link.title}
          href={link.href}
          className={`group col-span-full grid grid-cols-subgrid ${row} focus-visible:outline-2 focus-visible:outline-fd-primary`}
        >
          <span className="font-medium underline-offset-4 group-hover:underline">{link.title}</span>
          <span className="text-fd-muted-foreground text-pretty">{link.description}</span>
        </Link>
      ))}
    </nav>
  );

  return (
    <div
      className={`${page} @container flex flex-1 flex-col overflow-x-clip pb-24 [--stage:max(32rem,min(calc(100svh-3.5rem),60rem))] [--gutter:max(1rem,calc(50cqw-var(--fd-layout-width,1400px)/2+1rem))]`}
    >
      <Hero layout={layout} name={name} image={image} demo={demo} examples={examples}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
          <Heading as="h1" title={title} />
          <p className="max-w-xl text-[1.0625rem] leading-normal text-pretty">{description}</p>
          {actions}
          <Tear />
          {layout !== 'wide' && pages}
        </div>
        {layout === 'wide' && <div className="self-end">{pages}</div>}
      </Hero>

      {sections.map((section, n) => {
        const i = n + start;
        // steps run along a line, so their picture takes the width of the page
        const wide = section.graphic?.kind === 'steps';
        return (
          <section
            key={section.title}
            className={`grid grid-cols-[minmax(0,1fr)] items-start gap-x-16 gap-y-10 px-(--gutter) pt-24 lg:pt-32 ${
              wide || !section.graphic
                ? ''
                : i % 2
                  ? 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'
                  : 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'
            }`}
          >
            <div
              className={`grid grid-cols-[minmax(0,1fr)] gap-7 border-t-[1.5px] border-fd-foreground pt-8 *:max-w-xl lg:pt-10 dark:border-fd-foreground/55 ${i % 2 && !wide ? 'lg:order-1' : ''}`}
            >
              <Heading as="h2" title={section.title} />
              {section.description && (
                <p className="text-[1.0625rem] leading-normal text-pretty">{section.description}</p>
              )}
              {(section.facts || section.link) && <Tear back={i % 2 === 1 && !wide} />}
              {section.facts && (
                <dl className="flex flex-wrap gap-x-10 gap-y-5">
                  {section.facts.map((fact) => (
                    <div key={fact.label} className="flex flex-col-reverse gap-1.5">
                      <dt className="font-mono text-[0.6875rem] leading-4 text-fd-muted-foreground">
                        {fact.label}
                      </dt>
                      <dd className="text-2xl leading-none font-semibold tracking-[-0.02em] tabular-nums">
                        {fact.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {section.link && <Go href={section.link.href}>{section.link.title}</Go>}
            </div>
            {section.graphic && <Stage graphic={section.graphic} index={i} />}
          </section>
        );
      })}

      {/* the way in once more, beside the code if the first picture was another one */}
      <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-16 gap-y-10 px-(--gutter) pt-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pt-32">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
          <Tear />
          {actions}
        </div>
        {(image || demo) && examples.length > 0 ? (
          <Wall
            brand
            light={start}
            className="px-4 py-12 max-sm:-mx-(--gutter) sm:rounded-3xl sm:px-12"
          >
            <div className="relative">
              <Examples examples={examples} />
            </div>
          </Wall>
        ) : (
          pages
        )}
      </section>
    </div>
  );
}

/** the words that lead into the one after them, where a line shouldn't end */
const leading =
  /^(a|an|the|your|every|each|all|no|of|from|to|in|on|with|without|for|and|or|by|at|as|is|\d+)$/i;

/** a title in two voices, which turns to italics at the space that balances its lines best */
function Heading({ as: Tag, title }: { as: 'h1' | 'h2'; title: string }) {
  let at = title.length;
  for (let i = title.indexOf(' '); i !== -1; i = title.indexOf(' ', i + 1)) {
    if (leading.test(title.slice(title.lastIndexOf(' ', i - 1) + 1, i))) continue;
    if (Math.abs(title.length - 2 * i) < Math.abs(title.length - 2 * at)) at = i;
  }
  const span = layout === 'split' ? 'block' : '';
  return (
    <div className="@container">
      <Tag
        style={{ '--columns': Math.max(at, title.length - at) } as CSSProperties}
        // the longer line sets the size, a character is about half an em wide
        className={`text-[clamp(2.125rem,calc(100cqi/var(--columns)/0.52),var(--size))] text-balance wrap-anywhere ${looks[layout].title} ${Tag === 'h1' ? '[--size:var(--title)]' : '[--size:3.25rem]'}`}
      >
        <span className={span}>{title.slice(0, at)}</span>{' '}
        <span className={span && 'block italic'}>{title.slice(at + 1)}</span>
      </Tag>
    </div>
  );
}

/** the perforation between a text and what follows it, with chevrons toward the picture */
function Tear({ back = false }: { back?: boolean }) {
  if (layout !== 'split') return null;
  return (
    <div
      aria-hidden
      className={`flex items-center gap-3 text-fd-foreground/45 ${back ? 'lg:flex-row-reverse' : ''}`}
    >
      <span className="flex-1 border-t-[1.5px] [border-image:repeating-linear-gradient(to_right,currentColor_0_6px,transparent_6px_11px)_1]" />
      <svg
        viewBox="0 0 30 12"
        className={`h-3 max-lg:rotate-90 ${back ? 'lg:ltr:-scale-x-100' : 'lg:rtl:-scale-x-100'}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2 1.5 6.5 6 2 10.5M12 1.5 16.5 6 12 10.5M22 1.5 26.5 6 22 10.5" />
      </svg>
    </div>
  );
}

/** a plate cut to a point toward where it leads */
function Go({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group w-fit rounded-[2px] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-fd-primary"
    >
      <span
        className={`flex h-8 items-center rounded-[2px] bg-fd-primary px-3 text-sm text-fd-primary-foreground group-hover:bg-fd-primary/85 ${layout === 'split' ? 'pe-7 [clip-path:polygon(0_0,calc(100%-1rem)_0,100%_50%,calc(100%-1rem)_100%,0_100%)] rtl:[clip-path:polygon(1rem_0,100%_0,100%_100%,1rem_100%,0_50%)]' : ''}`}
      >
        {children}
      </span>
    </Link>
  );
}

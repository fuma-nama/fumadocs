import Link from 'fumadocs-core/link';
import { CodeBlock, Pre } from 'fumadocs-ui/components/codeblock';
import type { CSSProperties } from 'react';
import { type Graphic, Hero, type Layout, type Product, Stage, Text } from './home-graphics';

interface Content {
  name: string;
  title: string;
  description: string;
  install?: string;
  product: Product;
  sections: {
    title: string;
    description: string;
    graphic: Graphic;
    link?: { title: string; href: string };
  }[];
  links: { title: string; description: string; href: string }[];
}

// The text of the home page. Change it for your product, the design works as it is.
// Take every claim and number from its README or docs, in their tone: no jokes or slogans of your own. A description is
// up to 25 words on what the reader gains. In `sections` and `links`, code goes in backticks, like `--watch`, once at most
export const content: Content = {
  // the product's name as people write it, set in letters as large as the product. A mark that is text fits too, like ⌘K
  name: 'Product',
  // what the product is for, in three to eight words and without its name, which stands beside it
  title: 'Say what your product is for in one line.',
  // who it is for, and what they get from it. Search results show it too, so it has no backticks
  description: 'Say who it is for, and what they get from it.',
  // optional: the command that installs or starts the product
  install: 'npm install product',
  // the product itself, large on the first screen. Take the first of these that is possible:
  // 1. `{ kind: 'demo', demo: <Demo /> }` when it renders something in a browser, like a UI library: the visitor uses
  //    it right here. Install the product, copy the best demo of its website or examples to `components/demo.tsx` with
  //    its stylesheet and icons, start that file with `'use client'` and import it here. It shows what a user would
  //    build, so don't write one with items like "a" and "b". The page draws the frame, so take its own width, border,
  //    corners and shadow away. Its popups go in a portal. It must not take the focus or scroll the page on load, like
  //    a list that selects an item and scrolls to it
  // 2. `{ kind: 'image', src, dark, alt, width, height }` for an app, and for a CLI with a picture of its terminal.
  //    Look in the README and the website of the product. Crop the file to the app or the terminal itself, like with
  //    `sharp(file).extract({ left, top, width, height })`: no browser, margin or shadow around it, the page draws its
  //    own. Pictures in a README often have a window on a plain background, so cut inside the border of that window. All
  //    four corners of the file are the app, never transparent, and `width` and `height` are of the cropped file. One
  //    of 1600px or more takes the width of the page
  // 3. `code` when it has neither: the shortest example that shows what the product does
  product: {
    kind: 'code',
    title: 'example.ts',
    lang: 'ts',
    code: `import { create } from 'product';\n\nconst result = await create({ name: 'example' });`,
    output: { title: 'Output', lang: 'json', code: `{ "name": "example", "ready": true }` },
  },
  // two to four reasons to use the product, the strongest first. `title` is a claim, like "Update a whole monorepo in one
  // run.", not a label like "Monorepo support". `graphic` lets the visitor see that it is true before a click: another
  // demo or picture of the product if there is one, else code, for at most two sections in a row. The other kinds are
  // described at `Graphic` in `home-graphics.tsx`. `link.title` says what the reader does next, like "Connect an agent"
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
  ],
  // the main parts of the docs, two to five, not every page: the first is where "Get started" goes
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
  ],
};

const { name, title, description, install, product, links, sections } = content;
// the product decides how the first screen is composed: a large screenshot stands under the text, code under the name,
// and anything else beside the text
let layout: Layout = 'split';
if (product.kind === 'code') layout = 'poster';
else if (product.kind === 'image' && product.width >= 1600 && product.width > product.height)
  layout = 'wide';

const voice = `text-balance wrap-break-word ${
  layout === 'poster'
    ? 'leading-[1.08] font-bold tracking-tight'
    : 'font-display leading-[1.05] font-semibold tracking-[-0.012em]'
}`;
const sizes = {
  split: 'text-4xl sm:text-5xl',
  wide: 'text-4xl sm:text-6xl',
  poster: 'text-4xl',
};
const body = 'max-w-xl text-[1.0625rem] leading-normal text-pretty';
const focus =
  'focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-current';

export function HomePage() {
  const actions = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3">
      <Link
        href={links[0]?.href ?? '/docs'}
        className={`flex h-8 items-center rounded-xs bg-fd-primary px-3 text-sm text-fd-primary-foreground hover:bg-fd-primary/85 ${focus}`}
      >
        Get started
      </Link>
      {install && (
        <CodeBlock
          className="my-0 max-w-full min-w-0 rounded-xs border-0 bg-current/10 [--color-fd-muted-foreground:currentColor] *:first:top-1 *:first:right-1"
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

  return (
    <div className="@container flex flex-1 flex-col gap-24 overflow-x-clip pb-24 [--gutter:max(1rem,calc(50cqw-var(--fd-layout-width,1400px)/2+1rem))] lg:gap-32 lg:pb-32">
      <Hero layout={layout} name={name} product={product}>
        <h1 className={`${voice} ${sizes[layout]}`}>{title}</h1>
        <div className="grid gap-7">
          <p className={body}>{description}</p>
          {actions}
        </div>
      </Hero>

      {sections.map((section, i) => (
        <section
          key={section.title}
          className={`grid items-start gap-x-16 gap-y-10 px-(--gutter) *:min-w-0 ${i % 2 ? 'lg:grid-cols-[5fr_7fr]' : 'lg:grid-cols-[7fr_5fr] lg:*:first:order-1'}`}
        >
          <div className="grid gap-6 lg:sticky lg:top-24">
            <h2 className={`${voice} text-4xl`}>
              <Text>{section.title}</Text>
            </h2>
            <p className={body}>
              <Text>{section.description}</Text>
            </p>
            {section.link && (
              <Link
                href={section.link.href}
                className={`w-fit text-sm font-medium underline decoration-fd-primary decoration-2 underline-offset-6 hover:text-fd-primary ${focus}`}
              >
                <Text>{section.link.title}</Text>
              </Link>
            )}
          </div>
          <Stage graphic={section.graphic} index={i} />
        </section>
      ))}

      <section className="grid items-start gap-x-16 gap-y-10 px-(--gutter) *:min-w-0 lg:grid-cols-[5fr_7fr]">
        <div className="grid gap-7 border-t-[1.5px] border-current pt-8 lg:pt-10">
          <h2 className={`${voice} text-4xl`}>Start using {name}</h2>
          {actions}
        </div>
        <nav aria-label="Documentation" className="divide-y border-t-[1.5px] border-t-current">
          {links.map((link) => (
            <Link
              key={link.title}
              href={link.href}
              className={`group grid gap-x-6 gap-y-1 py-5 sm:grid-cols-[2fr_3fr] ${focus}`}
            >
              <span className="font-medium underline-offset-4 group-hover:underline">
                <Text>{link.title}</Text>
              </span>
              <span className="text-pretty text-fd-muted-foreground">
                <Text>{link.description}</Text>
              </span>
            </Link>
          ))}
        </nav>
      </section>
    </div>
  );
}

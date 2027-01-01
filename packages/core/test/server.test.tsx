import { describe, expect, it, vi } from 'vitest';
import {
  Children,
  Component,
  createContext,
  createElement,
  forwardRef,
  lazy,
  memo,
  Suspense,
  use,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { asMarkdown, jsxComponents, md, renderRoute, renderToMarkdown } from '@/server';
import * as reactServer from '@/server.react-server';

/** mimics Vite RSC: a callable proxy that throws when called on the server */
function clientReference(id: string) {
  const ref = () => {
    throw new Error(`Unexpectedly client reference export '${id}' is called on server`);
  };
  Object.assign(ref, { $$typeof: Symbol.for('react.client.reference'), $$id: id });
  return ref as unknown as (props: Record<string, unknown>) => ReactNode;
}

describe('components', () => {
  async function Callout({ title, children }: { title: string; children?: ReactNode }) {
    if (asMarkdown()) return md.linePrefix('> ')`**${title}**\n${children}`;

    return (
      <div className="callout">
        <p className="title">{title}</p>
        {children}
      </div>
    );
  }

  it('asMarkdown() is false outside of markdown rendering', async () => {
    expect(asMarkdown()).toBe(false);
    const out = await Callout({ title: 'Note' });
    expect(typeof out).toBe('object');
  });

  it('server components opt in and stringify their children', async () => {
    const out = await renderToMarkdown(
      <Callout title="Note">
        <p>hello</p>
        <p>world</p>
      </Callout>,
    );

    expect(out).toBe('> **Note**\n>\n> hello\n>\n> world');
  });

  it('parents keep access to child elements', async () => {
    function Tab({ children }: { children?: ReactNode }) {
      return <div role="tabpanel">{children}</div>;
    }

    async function Tabs({ items, children }: { items: string[]; children?: ReactNode }) {
      if (asMarkdown()) {
        const tabs = Children.toArray(children) as ReactElement<{ children?: ReactNode }>[];
        return md`${items.map((item, i) => md`### ${item}\n\n${tabs[i]?.props.children}\n\n`)}`;
      }

      return <div>{children}</div>;
    }

    const out = await renderToMarkdown(
      <Tabs items={['npm', 'pnpm']}>
        <Tab>
          <pre>
            <code className="language-bash">npm i</code>
          </pre>
        </Tab>
        <Tab>
          <p>pnpm add</p>
        </Tab>
      </Tabs>,
    );

    expect(out).toBe('### npm\n\n```bash\nnpm i\n```\n\n### pnpm\n\npnpm add');
  });

  it('md.indent keeps nested blocks inside list items', async () => {
    function Step({ children }: { title: string; children?: ReactNode }) {
      return <div>{children}</div>;
    }

    async function Steps({ children }: { children?: ReactNode }) {
      if (asMarkdown()) {
        const steps = Children.toArray(children) as ReactElement<{
          title: string;
          children?: ReactNode;
        }>[];

        return md`${steps.map(
          (step, i) =>
            md`${i + 1}. **${step.props.title}**\n${md.indent(3)`${step.props.children}`}`,
        )}`;
      }

      return <div>{children}</div>;
    }

    const out = await renderToMarkdown(
      <Steps>
        <Step title="Install">
          <p>run it</p>
          <pre>
            <code>npm i</code>
          </pre>
        </Step>
        <Step title="Done">
          <p>ok</p>
        </Step>
      </Steps>,
    );

    expect(out).toBe(
      [
        '1. **Install**',
        '',
        '   run it',
        '',
        '   ```',
        '   npm i',
        '   ```',
        '',
        '2. **Done**',
        '',
        '   ok',
      ].join('\n'),
    );
  });

  it("keeps components that don't call asMarkdown() as JSX syntax", async () => {
    function Card({ title, children }: { title: string; children?: ReactNode }) {
      return (
        <div className="card">
          <h3>{title}</h3>
          {children}
        </div>
      );
    }

    expect(
      await renderToMarkdown(
        <Card title="Hi">
          <p>body</p>
        </Card>,
      ),
    ).toBe('<Card title="Hi">\nbody\n</Card>');

    // inside an opted-in component
    expect(
      await renderToMarkdown(
        <Callout title="Note">
          <Card title="Hi">
            <p>body</p>
          </Card>
        </Callout>,
      ),
    ).toBe('> **Note**\n>\n> <Card title="Hi">\n> body\n> </Card>');
  });

  it('renders for search: the text of links, no images or code blocks, HTML tags', async () => {
    function Card({ title }: { title: string; data?: object; children?: ReactNode }) {
      return <div>{title}</div>;
    }
    // a component tells the targets apart, the Markdown of its children is for the same target
    function Note({ children }: { children: ReactNode }) {
      const target = asMarkdown();
      if (target) return md`${target === 'markdown' ? 'Note for agents: ' : ''}${children}`;
      return null;
    }
    const tree = (
      <Note>
        See the <a href="/guide">guide</a>
        <img src="/logo.png" alt="logo" />
        <pre>
          <code>code</code>
        </pre>
        <Card title="Deploy" data={{ a: 1 }}>
          <p>Ship it.</p>
        </Card>
      </Note>
    );

    expect(await renderToMarkdown(tree, { target: 'search' })).toBe(
      'See the guide<Card title="Deploy">Ship it.</Card>',
    );
    expect(await renderToMarkdown(tree)).toBe(
      [
        'Note for agents: See the [guide](/guide)',
        '![logo](/logo.png)',
        '',
        '```',
        'code',
        '```',
        '',
        '<Card title="Deploy" data={{"a":1}}>',
        'Ship it.',
        '</Card>',
      ].join('\n'),
    );
  });

  it('keeps the blank lines of code blocks', async () => {
    const code = 'a:\n\n\n- b\n\n- c';
    const block = (
      <pre>
        <code>{code}</code>
      </pre>
    );

    expect(await renderToMarkdown(block)).toBe(`\`\`\`\n${code}\n\`\`\``);
    expect(await renderToMarkdown(<blockquote>{block}</blockquote>)).toBe(
      '> ```\n> a:\n>\n>\n> - b\n>\n> - c\n> ```',
    );
    expect(
      await renderToMarkdown(
        <ul>
          <li>
            <p>item</p>
            {block}
            <ul>
              <li>nested</li>
            </ul>
          </li>
        </ul>,
      ),
    ).toBe('- item\n\n  ```\n  a:\n\n\n  - b\n\n  - c\n  ```\n  - nested');
  });

  it("renderRoute returns undefined for pages that don't opt in", async () => {
    function Plain() {
      return <p>html</p>;
    }
    async function Page({ path }: { path: string }) {
      if (!asMarkdown()) return null;
      return md`# ${path}`;
    }

    function Throws(): null {
      throw new Error('needs a context');
    }
    function OptsInThenThrows(): null {
      asMarkdown();
      throw new Error('real bug');
    }

    expect(await renderRoute(<Plain />)).toBeUndefined();
    expect(await renderRoute(<Page path="/about" />)).toBe('# /about');
    expect(await renderRoute(<Throws />)).toBeUndefined();
    await expect(renderRoute(<OptsInThenThrows />)).rejects.toThrow('real bug');
  });

  it('calling asMarkdown() opts in, even when returning JSX', async () => {
    function Footer() {
      asMarkdown();
      return (
        <footer>
          <p>bye</p>
        </footer>
      );
    }

    async function Page() {
      await new Promise((resolve) => setTimeout(resolve, 1));
      if (!asMarkdown()) return null;

      return (
        <>
          <h1>Title</h1>
          {Promise.resolve(<p>async</p>)}
          <Suspense fallback="loading">
            <Footer />
          </Suspense>
        </>
      );
    }

    expect(await renderToMarkdown(<Page />)).toBe('# Title\n\nasync\n\nbye');
  });

  it('supports lazy, memo and forwardRef', async () => {
    const Lazy = lazy(async () => ({
      default: () =>
        asMarkdown()
          ? md`
lazy\n\n
            `
          : null,
    }));
    const Memo = memo(function Memo() {
      return asMarkdown()
        ? md`
memo\n\n
          `
        : null;
    });
    const Fwd = forwardRef<HTMLDivElement>(function Fwd() {
      return asMarkdown()
        ? md`
fwd\n\n
          `
        : null;
    });
    const Opaque = memo(function Opaque() {
      return <p>never</p>;
    });

    expect(
      await renderToMarkdown(
        <>
          <Lazy />
          <Memo />
          <Fwd />
          <Opaque />
        </>,
      ),
    ).toBe('lazy\n\nmemo\n\nfwd\n\n<Opaque />');
  });

  it('md strips what formatters add: leading/trailing lines and common indentation', async () => {
    // alias so the formatter doesn't touch these templates
    const tag = md;

    expect(
      await tag`
      ## ${'Title'}

      1. one
         nested
    `,
    ).toBe('## Title\n\n1. one\n   nested');

    // Prettier's unindented style
    expect(
      await tag`
lazy

            `,
    ).toBe('lazy\n');

    // intentional indentation is kept
    expect(await tag`1. ${'title'}\n   body`).toBe('1. title\n   body');
    expect(await tag`plain`).toBe('plain');

    // the author's trailing newlines are kept
    expect(await tag`block\n\n`).toBe('block\n\n');
    expect(
      await tag`
block

`,
    ).toBe('block\n\n');
  });

  it('md resolves arrays, promises and nodes', async () => {
    expect(await md`${[1, ' and ', Promise.resolve('two')]}, ${<strong>x</strong>}`).toBe(
      '1 and two, **x**',
    );
  });
});

describe('client components', () => {
  it('falls back to JSX syntax with serializable props', async () => {
    const Tabs = clientReference('/src/components/tabs.tsx#Tabs');

    const out = await renderToMarkdown(
      createElement(
        Tabs,
        {
          items: ['npm', 'pnpm'],
          defaultIndex: 0,
          persist: true,
          hidden: false,
          onChange: () => {},
          icon: <span>x</span>,
          payload: { spec: 'x'.repeat(2000) },
          svg: '<svg>'.repeat(300),
          className: 'p-4',
          style: { color: 'red' },
        },
        <p>content</p>,
      ),
    );

    expect(out).toBe('<Tabs items={["npm","pnpm"]} defaultIndex={0} persist>\ncontent\n</Tabs>');
  });

  it('uses inline syntax inside inline content', async () => {
    const Link = clientReference('/src/link.tsx#Link');
    const Icon = clientReference('%2Fsrc%2Ficons%2Farrow-right.tsx#default');

    expect(
      await renderToMarkdown(
        <p>
          see {createElement(Link, { href: '/x' }, 'here')} {createElement(Icon, {})} now
        </p>,
      ),
    ).toBe('see <Link href="/x">here</Link> <ArrowRight /> now');
  });

  it('server wrappers give client components a markdown form', async () => {
    const LinkClient = clientReference('/src/link.tsx#Link');
    function Link({ href, children }: { href: string; children?: ReactNode }) {
      if (asMarkdown()) return md`[${children}](${href})`;
      return createElement(LinkClient, { href }, children);
    }

    expect(
      await renderToMarkdown(
        <p>
          see <Link href="/x">here</Link> now
        </p>,
      ),
    ).toBe('see [here](/x) now');
  });
});

describe('jsxComponents', () => {
  it('resolves provided components and stubs missing ones', async () => {
    async function Callout({ title, children }: { title: string; children?: ReactNode }) {
      if (asMarkdown()) return md.linePrefix('> ')`**${title}**\n${children}`;
      return <div>{children}</div>;
    }

    const _c = jsxComponents({ Callout });

    expect(
      await renderToMarkdown(
        <>
          <_c.Callout title="Note">{'hello\n'}</_c.Callout>
          <_c.Tabs items={['a']}>{'content\n'}</_c.Tabs>
        </>,
      ),
    ).toBe('> **Note**\n> hello\n\n<Tabs items={["a"]}>\ncontent\n</Tabs>');
  });

  it('names components without a Markdown form after their tag', async () => {
    function Box({ children }: { children?: ReactNode }) {
      return <div>{children}</div>;
    }

    // minified, like production builds, and a component under two tags, in a frozen object
    const _c = jsxComponents(
      Object.freeze({
        Card: (() => (props: object) => <div {...props} />)(),
        Note: Box,
        Aside: Box,
      }),
    );

    expect(
      await renderToMarkdown(
        <>
          <_c.Card title="A" />
          {'\n\n'}
          <_c.Note>{'hello'}</_c.Note>
          {'\n\n'}
          <_c.Aside>{'world'}</_c.Aside>
        </>,
      ),
    ).toBe('<Card title="A" />\n\n<Note>\nhello\n</Note>\n\n<Aside>\nworld\n</Aside>');
  });

  it('resolves the components of member tags', async () => {
    function Tabs({ children }: { children?: ReactNode }) {
      return <div>{children}</div>;
    }
    Tabs.Tab = ({ children }: { children?: ReactNode }) =>
      asMarkdown() ? md`- ${children}` : <div>{children}</div>;

    const { Tabs: T, kit } = jsxComponents({ Tabs }) as Record<string, typeof Tabs>;

    expect(
      await renderToMarkdown(
        <>
          <T>
            <T.Tab>one</T.Tab>
          </T>
          {'\n\n'}
          <kit.Tab>two</kit.Tab>
        </>,
      ),
    ).toBe('<Tabs>\n- one\n</Tabs>\n\n<kit.Tab>\ntwo\n</kit.Tab>');
    // React still takes a missing component for a function component
    expect(renderToStaticMarkup(<kit.Tab />)).toBe('');
  });
});

describe('host elements', () => {
  it('encodes the URLs of links and images', async () => {
    expect(
      await renderToMarkdown(
        <p>
          <a href="/files/Getting Started.pdf">Guide</a>{' '}
          <img src="/images/Setup <Screen>.png" alt="Setup" />{' '}
          <a href=" https://example.com/Foo_(bar)?q=a%20b ">Site</a>
        </p>,
      ),
    ).toBe(
      '[Guide](/files/Getting%20Started.pdf) ![Setup](/images/Setup%20%3CScreen%3E.png) [Site](https://example.com/Foo_(bar)?q=a%20b)',
    );
  });

  it('shows the URL of links without text', async () => {
    expect(
      await renderToMarkdown(
        <p>
          <a href="/docs">
            <svg />
          </a>
        </p>,
      ),
    ).toBe('[/docs](/docs)');
  });

  it('converts compiled MDX output', async () => {
    const tree = (
      <>
        <h2 id="install">
          <a href="#install">Install</a>
        </h2>
        {'\n'}
        <p>
          Run <code>npm i</code> to <strong>install</strong>, see <a href="/docs">docs</a>.
        </p>
        {'\n'}
        <pre>
          <code className="language-ts">
            <span className="line">
              <span>const</span>
              <span> a = 1;</span>
            </span>
            {'\n'}
            <span className="line">
              <span>a++;</span>
            </span>
          </code>
        </pre>
        {'\n'}
        <ul>
          {'\n'}
          <li>one</li>
          {'\n'}
          <li>
            two
            {'\n'}
            <ul>
              {'\n'}
              <li>nested</li>
              {'\n'}
            </ul>
          </li>
          {'\n'}
        </ul>
        {'\n'}
        <ol start={3}>
          {'\n'}
          <li>done</li>
          {'\n'}
        </ol>
        {'\n'}
        <blockquote>
          {'\n'}
          <p>quoted</p>
          {'\n'}
          <p>twice</p>
          {'\n'}
        </blockquote>
        {'\n'}
        <table>
          <thead>
            <tr>
              <th>a</th>
              <th>b|c</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td>
                <em>2</em>
              </td>
            </tr>
          </tbody>
        </table>
        {'\n'}
        <p>
          <img src="/x.png" alt="pic" />
        </p>
        {'\n'}
        <hr />
      </>
    );

    expect(await renderToMarkdown(tree)).toBe(
      [
        '## Install',
        '',
        'Run `npm i` to **install**, see [docs](/docs).',
        '',
        '```ts',
        'const a = 1;',
        'a++;',
        '```',
        '',
        '- one',
        '- two',
        '  - nested',
        '',
        '3. done',
        '',
        '> quoted',
        '>',
        '> twice',
        '',
        '| a   | b\\|c |',
        '| --- | ---- |',
        '| 1   | *2*  |',
        '',
        '![pic](/x.png)',
        '',
        '---',
      ].join('\n'),
    );
  });

  it('turns multi-line code without pre into a fence', async () => {
    expect(
      await renderToMarkdown(
        <div className="codeblock">
          <code className="language-ts">{'const a = 1;\na++;'}</code>
        </div>,
      ),
    ).toBe('```ts\nconst a = 1;\na++;\n```');
  });

  it('never glues blocks to preceding inline text', async () => {
    expect(
      await renderToMarkdown(
        <div>
          intro
          <ul>
            <li>
              item<pre>code</pre>
            </li>
          </ul>
        </div>,
      ),
    ).toBe('intro\n- item\n  ```\n  code\n  ```');
  });

  it('drops non-content elements and passes unknown ones through', async () => {
    expect(
      await renderToMarkdown(
        <section>
          <style>{'.a{}'}</style>
          <svg>
            <path d="M0 0" />
          </svg>
          {createElement('custom-element', {}, <p>inside</p>)}
        </section>,
      ),
    ).toBe('inside');
  });
});

describe('hook-using and class components (non-RSC SSR)', () => {
  it('avoids invalid hook call warnings when probing components with React hooks', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const TabsContext = createContext<{ items: string[] } | null>(null);

    function Tabs({ items, children }: { items: string[]; children?: ReactNode }) {
      const value = useMemo(() => ({ items }), [items]);
      const ref = useRef<HTMLDivElement>(null);
      useEffect(() => undefined, []);
      return (
        <TabsContext.Provider value={value}>
          <div ref={ref}>{children}</div>
        </TabsContext.Provider>
      );
    }

    function Tab({ value, children }: { value: string; children?: ReactNode }) {
      const ctx = useContext(TabsContext);
      if (!ctx) throw new Error('You must wrap your component in <Tabs>');
      return <div data-value={value}>{children}</div>;
    }

    const MemoHook = memo(function MemoHook({ label }: { label: string }) {
      const [v] = useState(label);
      useLayoutEffect(() => undefined, []);
      return <span>{v}</span>;
    });

    const ForwardRefHook = forwardRef<HTMLDivElement, { label: string }>(function ForwardRefHook(
      { label },
      ref,
    ) {
      const id = useId();
      return (
        <div ref={ref} id={id}>
          {label}
        </div>
      );
    });

    const LazyHook = lazy(async () => ({
      default: function LazyInner({ label }: { label: string }) {
        const [v] = useState(label);
        return <div>{v}</div>;
      },
    }));

    function ExternalStoreHook() {
      useSyncExternalStore(
        () => () => undefined,
        () => 'client',
      );
      return <div>store</div>;
    }

    function SuspendingHook() {
      use(new Promise(() => undefined));
      return null;
    }

    class ClassComp extends Component<{ label: string }> {
      render() {
        return <div>{this.props.label}</div>;
      }
    }

    function Wrapper({ children }: { children?: ReactNode }) {
      if (asMarkdown()) return md.linePrefix('> ')`${children}`;
      return <div>{children}</div>;
    }

    const _c = jsxComponents({ Tabs, Tab });

    try {
      const tree = (
        <>
          <_c.Tabs items={['npm', 'pnpm']}>
            <_c.Tab value="npm">{'`npm i`'}</_c.Tab>
            <_c.Tab value="pnpm">{'`pnpm add`'}</_c.Tab>
          </_c.Tabs>
          {/* direct JSX elements (e.g. imported directly in MDX) */}
          <Tabs items={['a']}>
            <Tab value="a">direct</Tab>
          </Tabs>
          <Wrapper>
            <MemoHook label="m" />
            <ForwardRefHook label="f" />
            <LazyHook label="l" />
          </Wrapper>
          <ExternalStoreHook />
          <SuspendingHook />
          <ClassComp label="c" />
        </>
      );

      const markdown = await renderToMarkdown(tree);
      const search = await renderToMarkdown(tree, { target: 'search' });

      expect(errorSpy).not.toHaveBeenCalled();
      expect(markdown).toContain('<Tabs items={["npm","pnpm"]}>');
      expect(markdown).toContain('<Tab value="npm">\n`npm i`\n</Tab>');
      expect(markdown).toContain('<Tabs items={["a"]}>\n<Tab value="a">\ndirect\n</Tab>\n</Tabs>');
      expect(markdown).toContain('> <MemoHook label="m" />');
      expect(markdown).toContain('> <ForwardRefHook label="f" />');
      expect(markdown).toContain('> <LazyInner label="l" />');
      expect(markdown).toContain('<ExternalStoreHook />');
      expect(markdown).toContain('<SuspendingHook />');
      expect(markdown).toContain('<ClassComp label="c" />');
      expect(search).toContain('<Tabs>');
      expect(search).toContain('<Tab value="npm">`npm i`</Tab>');
      expect(await renderRoute(<ClassComp label="c" />)).toBeUndefined();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('supports components that call hooks before opting in with asMarkdown() and re-entrant calls', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    function HookBeforeOptIn({ items }: { items: string[] }) {
      const joined = useMemo(() => items.join(' | '), [items]);
      if (asMarkdown()) return joined;
      return <span>{joined}</span>;
    }

    function Inner({ text }: { text: string }) {
      const [v] = useState(text);
      return <span>{v}</span>;
    }

    function Outer({ text }: { text: string }) {
      return Inner({ text });
    }

    try {
      const out = await renderToMarkdown(
        <>
          <HookBeforeOptIn items={['a', 'b']} />
          <Outer text="nested" />
        </>,
      );

      expect(errorSpy).not.toHaveBeenCalled();
      expect(out).toBe('a | b\n<Outer text="nested" />');
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('react-server entry renders opted-in components and client references cleanly', async () => {
    function Note({ children }: { children?: ReactNode }) {
      if (reactServer.asMarkdown()) return reactServer.md.linePrefix('> ')`${children}`;
      return <div>{children}</div>;
    }
    const Tabs = clientReference('/src/tabs.tsx#Tabs');

    expect(
      await reactServer.renderToMarkdown(
        <Note>{createElement(Tabs, { items: ['npm'] }, 'body')}</Note>,
      ),
    ).toBe('> <Tabs items={["npm"]}>\n> body\n> </Tabs>');
  });
});

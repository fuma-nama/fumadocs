import { expect, test } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FrameworkProvider } from 'fumadocs-core/framework';
import { DocsLayout } from '../src/layouts/docs';
import { DocsPage } from '../src/layouts/docs/page';
import { DocsLayout as NotebookLayout } from '../src/layouts/notebook';
import { DocsPage as NotebookPage } from '../src/layouts/notebook/page';

const tree = { name: 'Docs', children: [] };
const toc = [{ title: 'Usage', url: '#usage', depth: 2 }];

function render(children: ReactNode) {
  return renderToStaticMarkup(
    <FrameworkProvider
      usePathname={() => '/docs'}
      useParams={() => ({})}
      useRouter={() => ({ push() {}, refresh() {} })}
    >
      {children}
    </FrameworkProvider>,
  );
}

test.each([
  ['docs', DocsLayout, DocsPage],
  ['notebook', NotebookLayout, NotebookPage],
])('the %s layout reserves the TOC column before the article', (_, Layout, Page) => {
  const html = render(
    <Layout tree={tree}>
      <Page toc={toc} />
    </Layout>,
  );
  const reserved = html.indexOf('data-reserve-toc=');

  expect(reserved).toBeGreaterThan(-1);
  expect(reserved).toBeLessThan(html.indexOf('id="nd-page"'));
  expect(html).toContain('xl:has-[&gt;[data-reserve-toc]]:[--fd-toc-width:268px]');
});

test.each([
  ['docs', DocsLayout, DocsPage],
  ['notebook', NotebookLayout, NotebookPage],
])('the %s layout reserves nothing without its own TOC', (_, Layout, Page) => {
  const slots = {
    toc: {
      provider: ({ children }: { children?: ReactNode }) => children,
      main: () => null,
      popover: () => null,
    },
  };

  for (const props of [{ full: true }, { tableOfContent: { enabled: false } }, { slots }]) {
    const html = render(
      <Layout tree={tree}>
        <Page toc={toc} {...props} />
      </Layout>,
    );
    expect(html).not.toContain('data-reserve-toc=');
  }
});

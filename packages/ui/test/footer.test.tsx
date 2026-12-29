import { expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FrameworkProvider } from 'fumadocs-core/framework';
import { loader } from 'fumadocs-core/source';
import { TreeContextProvider } from '../src/contexts/tree';
import { Footer } from '../src/layouts/docs/page/slots/footer';

const source = loader({
  baseUrl: '/docs',
  source: {
    files: [
      { type: 'page', path: 'index.mdx', data: { title: 'Home' } },
      {
        type: 'meta',
        path: 'guide/meta.json',
        data: { title: 'Guide', root: true, pagesIndex: 'index' },
      },
      { type: 'page', path: 'guide/index.mdx', data: { title: 'Overview' } },
      { type: 'page', path: 'guide/setup.mdx', data: { title: 'Setup' } },
      {
        type: 'meta',
        path: 'api/meta.json',
        data: { title: 'API', root: true, pagesIndex: 'external:[API](https://example.com)' },
      },
      { type: 'page', path: 'api/client.mdx', data: { title: 'Client' } },
    ],
  },
});

function renderFooter(pathname: string) {
  const html = renderToStaticMarkup(
    <FrameworkProvider
      usePathname={() => pathname}
      useParams={() => ({})}
      useRouter={() => ({ push() {}, refresh() {} })}
    >
      <TreeContextProvider tree={source.getPageTree()}>
        <Footer />
      </TreeContextProvider>
    </FrameworkProvider>,
  );

  return Array.from(html.matchAll(/<a href="([^"]+)"/g), (m) => m[1]);
}

test('the footer links the index page of a root folder', () => {
  expect(renderFooter('/docs/guide')).toEqual(['/docs/guide/setup']);
  expect(renderFooter('/docs/guide/setup')).toEqual(['/docs/guide']);
});

test('the footer skips an external index of a root folder', () => {
  expect(renderFooter('/docs/api/client')).toEqual([]);
});

import { expect, test, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FrameworkProvider } from 'fumadocs-core/framework';
import * as base from '../src/components/dialog/search';
import { useSearchContext } from '../src/contexts/search';

function SearchDialog(props: Omit<ComponentProps<typeof base.SearchDialog>, 'dialogHandle'>) {
  return <base.SearchDialog {...props} dialogHandle={useSearchContext().dialogHandle} />;
}

test('a failed search keeps the previous results', () => {
  const html = renderToStaticMarkup(
    <FrameworkProvider
      usePathname={() => '/'}
      useParams={() => ({})}
      useRouter={() => ({ push: vi.fn(), refresh: vi.fn() })}
    >
      <SearchDialog
        open
        onOpenChange={() => {}}
        search="second"
        onSearchChange={() => {}}
        data={{
          query: 'first',
          items: [
            {
              id: 'first',
              type: 'page',
              url: '/first',
              content: 'Result of first',
              hastContent: {
                type: 'root',
                children: [{ type: 'text', value: 'Result of first' }],
              },
            },
          ],
        }}
        error={new Error('Unauthorized')}
      >
        <base.SearchDialogList />
      </SearchDialog>
    </FrameworkProvider>,
  );

  expect(html).toContain('Search failed');
  expect(html).toContain('Result of first');
});

test('the close button keeps its visible text in its accessible name', () => {
  const html = renderToStaticMarkup(
    <FrameworkProvider
      usePathname={() => '/'}
      useParams={() => ({})}
      useRouter={() => ({ push: vi.fn(), refresh: vi.fn() })}
    >
      <SearchDialog open onOpenChange={() => {}} search="" onSearchChange={() => {}}>
        <base.SearchDialogClose />
      </SearchDialog>
    </FrameworkProvider>,
  );

  expect(html).toContain('ESC<span class="sr-only">Close Search</span>');
  expect(html).not.toContain('aria-label="Close Search"');
});

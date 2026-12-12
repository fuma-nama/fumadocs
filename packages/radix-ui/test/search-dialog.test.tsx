// @vitest-environment jsdom
import { expect, onTestFinished, test, vi } from 'vitest';
import { act, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { FrameworkProvider } from 'fumadocs-core/framework';
import * as radix from '../src/components/dialog/search';
import * as base from '@fumadocs/base-ui/components/dialog/search';
import { useSearchContext } from '@fumadocs/base-ui/contexts/search';

function BaseSearchDialog(props: Omit<ComponentProps<typeof base.SearchDialog>, 'dialogHandle'>) {
  return <base.SearchDialog {...props} dialogHandle={useSearchContext().dialogHandle} />;
}

test.each([
  ['Radix UI', radix.SearchDialog, radix.SearchDialogList],
  ['Base UI', BaseSearchDialog, base.SearchDialogList],
] as const)(
  '%s: a failed search keeps the previous results',
  (_, SearchDialog, SearchDialogList) => {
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
          <SearchDialogList />
        </SearchDialog>
      </FrameworkProvider>,
    );

    expect(html).toContain('Search failed');
    expect(html).toContain('Result of first');
  },
);

test.each([
  ['Radix UI', radix.SearchDialog, radix.SearchDialogClose],
  ['Base UI', BaseSearchDialog, base.SearchDialogClose],
] as const)(
  '%s: the close button keeps its visible text in its accessible name',
  (_, SearchDialog, SearchDialogClose) => {
    const html = renderToStaticMarkup(
      <FrameworkProvider
        usePathname={() => '/'}
        useParams={() => ({})}
        useRouter={() => ({ push: vi.fn(), refresh: vi.fn() })}
      >
        <SearchDialog open onOpenChange={() => {}} search="" onSearchChange={() => {}}>
          <SearchDialogClose />
        </SearchDialog>
      </FrameworkProvider>,
    );

    expect(html).toContain('ESC<span class="sr-only">Close Search</span>');
    expect(html).not.toContain('aria-label="Close Search"');
  },
);

test.each([
  ['Radix UI', radix.SearchDialog, radix.SearchDialogContent, radix.SearchDialogInput],
  ['Base UI', BaseSearchDialog, base.SearchDialogContent, base.SearchDialogInput],
] as const)(
  '%s: closing the dialog returns focus to the element focused before it opened',
  async (_, SearchDialog, SearchDialogContent, SearchDialogInput) => {
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
    const opener = document.body.appendChild(document.createElement('button'));
    const root = createRoot(document.body.appendChild(document.createElement('div')));
    onTestFinished(() => {
      act(() => root.unmount());
      document.body.replaceChildren();
    });
    const render = async (open: boolean) => {
      await act(async () =>
        root.render(
          <FrameworkProvider
            usePathname={() => '/'}
            useParams={() => ({})}
            useRouter={() => ({ push: vi.fn(), refresh: vi.fn() })}
          >
            <SearchDialog open={open} onOpenChange={() => {}} search="" onSearchChange={() => {}}>
              <SearchDialogContent>
                <SearchDialogInput />
              </SearchDialogContent>
            </SearchDialog>
          </FrameworkProvider>,
        ),
      );
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    };

    opener.focus();
    await render(true);
    expect(document.activeElement).not.toBe(opener);
    await render(false);
    expect(document.activeElement).toBe(opener);
  },
);

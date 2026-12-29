// @vitest-environment jsdom
import { expect, onTestFinished, test, vi } from 'vitest';
import { act, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { FrameworkProvider } from 'fumadocs-core/framework';
import * as base from '../src/components/dialog/search';
import { SearchProvider, useSearchContext } from '../src/contexts/search';
import { FullSearchTrigger, SearchTrigger } from '../src/layouts/shared/slots/search-trigger';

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

test('closing the dialog returns focus to the element focused before it opened', async () => {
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
            <base.SearchDialogContent>
              <base.SearchDialogInput />
            </base.SearchDialogContent>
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
});

test('pressing Enter on the close button does not select the active result', async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });
  const push = vi.fn();
  const onOpenChange = vi.fn();
  const items = [
    {
      id: 'first',
      type: 'page' as const,
      url: '/first',
      content: 'First',
      hastContent: { type: 'root' as const, children: [{ type: 'text' as const, value: 'First' }] },
    },
    {
      id: 'second',
      type: 'page' as const,
      url: '/second',
      content: 'Second',
      hastContent: {
        type: 'root' as const,
        children: [{ type: 'text' as const, value: 'Second' }],
      },
    },
  ];

  await act(async () =>
    root.render(
      <FrameworkProvider
        usePathname={() => '/'}
        useParams={() => ({})}
        useRouter={() => ({ push, refresh: vi.fn() })}
      >
        <SearchDialog
          open
          onOpenChange={onOpenChange}
          search=""
          onSearchChange={() => {}}
          data={{ query: '', items }}
        >
          <base.SearchDialogContent>
            <base.SearchDialogHeader>
              <base.SearchDialogInput />
              <base.SearchDialogClose />
            </base.SearchDialogHeader>
            <base.SearchDialogList />
          </base.SearchDialogContent>
        </SearchDialog>
      </FrameworkProvider>,
    ),
  );
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  const input = document.querySelector<HTMLInputElement>('[data-fd-search-dialog-input]');
  const closeButton = [...document.querySelectorAll('button')].find((button) =>
    button.textContent?.includes('ESC'),
  );
  expect(input).not.toBeNull();
  expect(closeButton).not.toBeUndefined();

  await act(async () => {
    input!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
  });
  expect(input!.getAttribute('aria-activedescendant')).toBe('fd-search-option-second');

  closeButton!.focus();
  const closeEnter = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
  });
  await act(async () => {
    closeButton!.dispatchEvent(closeEnter);
  });

  expect(push).not.toHaveBeenCalled();
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(closeEnter.defaultPrevented).toBe(false);

  const content = document.getElementById('fd-search-dialog-content') ?? document.body;
  for (const state of ['', 'true', 'plaintext-only']) {
    const editable = content.appendChild(document.createElement('div'));
    editable.setAttribute('contenteditable', state);
    editable.tabIndex = 0;
    editable.focus();
    const editableEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      editable.dispatchEvent(editableEnter);
    });
    expect(push).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(editableEnter.defaultPrevented).toBe(false);
    editable.remove();
  }

  const inputEnter = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
  });
  await act(async () => {
    input!.dispatchEvent(inputEnter);
  });

  expect(push).toHaveBeenCalledWith('/second');
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(inputEnter.defaultPrevented).toBe(true);
});

test('search triggers open a custom dialog that ignores `dialogHandle`', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  for (const Trigger of [SearchTrigger, FullSearchTrigger]) {
    await act(async () =>
      root.render(
        <SearchProvider
          key={Trigger.name}
          SearchDialog={({ open }) => <output>{open ? 'open' : 'closed'}</output>}
        >
          <Trigger />
        </SearchProvider>,
      ),
    );
    expect(container.querySelector('output')?.textContent).toBe('closed');
    await act(async () => container.querySelector('button')?.click());
    expect(container.querySelector('output')?.textContent).toBe('open');
  }
});

test('the active search option keeps an outline in forced colors', async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  onTestFinished(() => {
    act(() => root.unmount());
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  await act(async () =>
    root.render(
      <FrameworkProvider
        usePathname={() => '/'}
        useParams={() => ({})}
        useRouter={() => ({ push: vi.fn(), refresh: vi.fn() })}
      >
        <SearchDialog open onOpenChange={() => {}} search="" onSearchChange={() => {}}>
          <base.SearchDialogContent>
            <base.SearchDialogList
              defaultItems={[
                { id: 'first', type: 'page', url: '/first', content: 'First' },
                { id: 'second', type: 'page', url: '/second', content: 'Second' },
              ]}
            />
          </base.SearchDialogContent>
        </SearchDialog>
      </FrameworkProvider>,
    ),
  );
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  const active = document.querySelector('[role="option"][aria-selected="true"]')!;
  expect(active.textContent).toContain('First');
  expect(active.className).toContain('forced-colors:outline-[Highlight]');
  const inactive = document.querySelector('[role="option"][aria-selected="false"]')!;
  expect(inactive.className).not.toContain('forced-colors:');
});

// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FrameworkProvider } from 'fumadocs-core/framework';
import * as radix from '../src/components/dialog/search';
import * as base from '@fumadocs/base-ui/components/dialog/search';
import { useSearchContext } from '@fumadocs/base-ui/contexts/search';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function BaseSearchDialog(props: Omit<ComponentProps<typeof base.SearchDialog>, 'dialogHandle'>) {
  return <base.SearchDialog {...props} dialogHandle={useSearchContext().dialogHandle} />;
}

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

test.each([
  ['Radix UI', radix.SearchDialog, radix.SearchDialogContent, radix.SearchDialogInput],
  ['Base UI', BaseSearchDialog, base.SearchDialogContent, base.SearchDialogInput],
] as const)(
  '%s: closing the dialog returns focus to the element focused before it opened',
  async (_, SearchDialog, SearchDialogContent, SearchDialogInput) => {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    root = createRoot(document.body.appendChild(document.createElement('div')));
    const render = (open: boolean) =>
      root!.render(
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
      );

    await act(async () => render(true));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(document.activeElement).not.toBe(opener);

    await act(async () => render(false));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(document.activeElement).toBe(opener);
  },
);

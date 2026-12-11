// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { FrameworkProvider } from 'fumadocs-core/framework';
import type { ReactNode } from 'react';
import * as radix from '../src/components/sidebar/base';
import * as base from '@fumadocs/base-ui/components/sidebar/base';

const packages = [
  ['Radix UI', radix],
  ['Base UI', base],
] as const;

function Framework({ children }: { children: ReactNode }) {
  return (
    <FrameworkProvider
      usePathname={() => '/docs/b'}
      useParams={() => ({})}
      useRouter={() => ({ push() {}, refresh() {} })}
    >
      {children}
    </FrameworkProvider>
  );
}

function matchMedia(matches: boolean) {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  window.matchMedia = (query) =>
    Object.assign(new EventTarget(), { matches, media: query }) as MediaQueryList;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

test.each(packages)(
  '%s: the active sidebar item is marked as the current page',
  (_, { SidebarProvider, SidebarItem }) => {
    const html = renderToStaticMarkup(
      <Framework>
        <SidebarProvider>
          <SidebarItem href="/docs/a">A</SidebarItem>
          <SidebarItem href="/docs/b" active>
            B
          </SidebarItem>
        </SidebarProvider>
      </Framework>,
    );

    expect(html).toContain('<a href="/docs/b" data-active="true" aria-current="page"');
    expect(html).toContain('<a href="/docs/a" data-active="false"');
    expect(html.match(/aria-current/g)).toHaveLength(1);
  },
);

test.each(packages)(
  '%s: the drawer is not rendered until it opens',
  async (_, { SidebarProvider, SidebarTrigger, SidebarDrawerContent, SidebarItem }) => {
    matchMedia(true);
    const container = document.body.appendChild(document.createElement('div'));

    await act(() =>
      createRoot(container).render(
        <Framework>
          <SidebarProvider>
            <SidebarTrigger>Menu</SidebarTrigger>
            <SidebarDrawerContent>
              <SidebarItem href="/docs/b" active>
                B
              </SidebarItem>
            </SidebarDrawerContent>
          </SidebarProvider>
        </Framework>,
      ),
    );
    expect(container.querySelector('#nd-sidebar-mobile')).toBe(null);

    await act(() => container.querySelector('button')?.click());
    expect(container.querySelector('#nd-sidebar-mobile')?.getAttribute('data-state')).toBe('open');
  },
);

async function hydrateFullSidebar(
  { SidebarProvider, SidebarContent, SidebarItem }: (typeof packages)[number][1],
  small: boolean,
) {
  matchMedia(small);
  const page = (
    <Framework>
      <SidebarProvider>
        <SidebarContent>
          {({ ref }) => (
            <aside id="nd-sidebar" ref={ref}>
              <SidebarItem href="/docs/b" active>
                B
              </SidebarItem>
            </aside>
          )}
        </SidebarContent>
      </SidebarProvider>
    </Framework>
  );
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = renderToString(page);
  const measure = vi.spyOn(Element.prototype, 'getBoundingClientRect');

  await act(() => hydrateRoot(container, page));
  return measure.mock.contexts.some((element) => element instanceof HTMLAnchorElement);
}

test.each(packages)(
  '%s: while hydrating on a small screen, the hidden full sidebar does not scroll to its active item',
  async (_, ui) => {
    expect(await hydrateFullSidebar(ui, true)).toBe(false);
  },
);

test.each(packages)(
  '%s: while hydrating on a wide screen, the full sidebar scrolls to its active item',
  async (_, ui) => {
    expect(await hydrateFullSidebar(ui, false)).toBe(true);
  },
);

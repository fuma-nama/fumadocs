// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FrameworkProvider } from 'fumadocs-core/framework';
import { SearchProvider } from '../src/contexts/search';

let root: Root;

beforeEach(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root.render(
      <FrameworkProvider
        usePathname={() => '/'}
        useParams={() => ({})}
        useRouter={() => ({ push: vi.fn(), refresh: vi.fn() })}
      >
        <SearchProvider SearchDialog={({ open }) => (open ? <p>search is open</p> : null)}>
          page
        </SearchProvider>
      </FrameworkProvider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});

test.each([
  ['US', { key: 'k', code: 'KeyK' }, true],
  ['Russian', { key: 'л', code: 'KeyK' }, true],
  ['Greek', { key: 'κ', code: 'KeyK' }, true],
  ['Dvorak, K moved to another key', { key: 'k', code: 'KeyV' }, true],
  ['Dvorak, T on the physical K key', { key: 't', code: 'KeyK' }, false],
  ['Latvian, AltGr+K types a letter', { key: 'ķ', code: 'KeyK', altKey: true }, false],
])('Ctrl+K with %s layout', async (_, init, opens) => {
  await act(async () =>
    window.dispatchEvent(new KeyboardEvent('keydown', { ...init, ctrlKey: true, bubbles: true })),
  );

  expect(document.body.textContent?.includes('search is open')).toBe(opens);
});

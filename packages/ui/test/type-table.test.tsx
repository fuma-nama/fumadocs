// @vitest-environment jsdom
import { expect, onTestFinished, test, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TypeTable } from '../src/components/type-table';

function setHash(hash: string) {
  window.history.replaceState(null, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

test('type table opens the row of the URL hash, on load and when it changes', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.history.replaceState(null, '', '#props-name');
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    container.remove();
    window.history.replaceState(null, '', '/');
    vi.unstubAllGlobals();
  });

  await act(async () =>
    root.render(
      <TypeTable id="props" type={{ name: { type: 'string' }, 标签: { type: 'string' } }} />,
    ),
  );
  const isOpen = () =>
    Array.from(container.querySelectorAll('button'), (row) => row.getAttribute('aria-expanded'));
  expect(isOpen()).toEqual(['true', 'false']);

  await act(async () => setHash(`#${encodeURIComponent('props-标签')}`));
  expect(isOpen()).toEqual(['true', 'true']);
});

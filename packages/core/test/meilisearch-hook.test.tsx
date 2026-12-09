// @vitest-environment jsdom
import type { Meilisearch } from 'meilisearch';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { useMeilisearch } from '@/search/client/meilisearch';

test('Meilisearch keeps a literal comma in a tag', async () => {
  const search = vi.fn(async () => ({ hits: [] }));
  const client = { index: () => ({ search }) } as unknown as Meilisearch;
  const container = document.createElement('div');
  const root = createRoot(container);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  function Search({ tag }: { tag: string }) {
    const { onSearchChange } = useMeilisearch({ client, indexName: 'docs', tag, delayMs: 0 });
    return <button onClick={() => onSearchChange('guide')}>Search</button>;
  }

  try {
    await act(() => root.render(<Search tag="Ops,EMEA" />));
    await act(() => container.querySelector('button')!.click());
    await act(() => vi.waitFor(() => expect(search).toHaveBeenCalledTimes(1)));
    expect(search).toHaveBeenLastCalledWith('guide', { filter: ['tag = "Ops,EMEA"'], limit: 20 });
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

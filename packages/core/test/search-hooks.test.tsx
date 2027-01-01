// @vitest-environment jsdom
import type { Meilisearch } from 'meilisearch';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { structure } from '@/mdx-plugins';
import { createSearchAPI } from '@/search/server';
import { flexsearch } from '@/search/flexsearch';
import { useHighlightQuery, type UseSearchReturn } from '@/search/use-search';
import { useMeilisearch } from '@/search/client/meilisearch';
import { useFlexsearchStatic } from '@/search/client/flexsearch-static';
import { useStaticSearch } from '@/search/client/orama-static';

/** search `guide` with a search hook, until it has results */
async function searchGuide(useHook: () => UseSearchReturn): Promise<UseSearchReturn> {
  const root = createRoot(document.createElement('div'));
  let result: UseSearchReturn | undefined;
  function Search() {
    result = useHook();
    return null;
  }

  try {
    root.render(<Search />);
    await vi.waitFor(() => expect(result).toBeDefined());
    result!.onSearchChange('guide');
    await vi.waitFor(() => expect(result!.data ?? result!.error).toBeDefined());
    return result!;
  } finally {
    root.unmount();
  }
}

test.each([
  ['Ops,EMEA', ['tag = "Ops,EMEA"']],
  ['', []],
  [[], []],
])('Meilisearch filters by the tag %j', async (tag, filter) => {
  const search = vi.fn(async () => ({ hits: [] }));
  const client = { index: () => ({ search }) } as unknown as Meilisearch;

  await searchGuide(() => useMeilisearch({ client, indexName: 'docs', tag, delayMs: 0 }));
  expect(search).toHaveBeenLastCalledWith('guide', { filter, limit: 20 });
});

// a literal comma, and empty tags that filter nothing
test.each(['Ops,EMEA', '', []])('static search finds the page with the tag %j', async (tag) => {
  const indexes = [
    {
      id: '/docs/ops',
      title: 'Ops guide',
      structuredData: structure('The guide of the Ops team.'),
      url: '/docs/ops',
      tag: 'Ops,EMEA',
    },
  ];
  const exported: Record<string, unknown> = {
    '/flexsearch.json': await flexsearch({ indexes }).export(),
    '/orama.json': await createSearchAPI('advanced', { indexes }).export(),
  };
  vi.stubGlobal('fetch', async (from: string) => Response.json(exported[from]));

  for (const useHook of [
    () => useFlexsearchStatic({ from: '/flexsearch.json', tag, delayMs: 0 }),
    () => useStaticSearch({ from: '/orama.json', tag, delayMs: 0 }),
  ]) {
    const { data, error } = await searchGuide(useHook);
    expect(error).toBeUndefined();
    expect(data?.items.length).toBeGreaterThan(0);
  }
  vi.unstubAllGlobals();
});

test.each([
  ['cafe', 'Café, CAFÉ and cafe\u0301s', ['Café', 'CAFÉ', 'cafe']],
  ['Übersicht', 'Ubersicht', ['Ubersicht']],
  ['cai dat', 'Cài đặt', ['Cài', 'đặt']],
  ['lodz', 'Łódź', ['Łódź']],
  ['calistirma', 'Çalıştırma', ['Çalıştırma']],
  ['αθηνα', 'Αθήνα', ['Αθήνα']],
  ['اعداد', 'إعداد المشروع', ['إعداد']],
  ['елка', 'Ёлка', ['Ёлка']],
  ['가', '가격, 각도', ['가']],
  ['か', 'かが', ['か']],
  ['கெ', 'கெ கொ', ['கெ']],
  ['c++', 'C++ & é', ['C++']],
])('highlights %j in %j', (query, text, expected) => {
  const highlights = new Map<string, Set<StaticRange>>();
  vi.stubGlobal('Highlight', Set);
  vi.stubGlobal('CSS', { highlights });
  const element = document.createElement('p');
  element.textContent = text;
  const root = createRoot(document.createElement('div'));
  let ref!: (element: Element) => () => void;
  function Highlighted() {
    ref = useHighlightQuery(query);
    return null;
  }

  flushSync(() => root.render(<Highlighted />));
  const clean = ref(element);
  const ranges = [...highlights.get('fd-search')!];
  expect(ranges.map((range) => text.slice(range.startOffset, range.endOffset))).toEqual(expected);

  clean();
  expect(highlights.get('fd-search')!.size).toBe(0);
  root.unmount();
  vi.unstubAllGlobals();
});

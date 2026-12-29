import { createFactory } from '@fumadocs/factory/cloud';
import { createFromSource } from 'fumadocs-core/search/server';
import { $routeHandler } from 'fuma-cli/macros/route-handler';
import { source } from '@/lib/source';

const factory = createFactory();
// the index is built on the first search
const search = createFromSource(source);

// for its options, see https://factory.fumadocs.dev/docs/ai-chat
const chat = factory.chat({
  knowledge: {
    docs: {
      description: 'The pages of these docs, read one with its URL.',
      search: ({ query }) => search.search(query),
      async read(url) {
        const page = source.getPageByHref(url)?.page;
        if (!page || !('getText' in page.data)) return;

        return await page.data.getText('processed');
      },
    },
  },
});

export const handler = $routeHandler(
  {
    methods: ['POST'],
    params: [],
  },
  async (req) => chat(req),
);

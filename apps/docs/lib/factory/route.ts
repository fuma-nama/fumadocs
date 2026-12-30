import { createFactory } from '@fumadocs/factory/cloud';
import { $routeHandler } from 'fuma-cli/macros/route-handler';
import { source } from '@/lib/source';

// for its options, see https://factory.fumadocs.dev/docs/ai-chat
const chat = createFactory().chat({ source });

export const handler = $routeHandler(
  {
    methods: ['POST'],
    params: [],
  },
  async (req) => chat(req),
);

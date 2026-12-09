import * as __fdm from "fumadocs-mdx/runtime/macro.browser";

import { z } from 'zod';

export const docs = __fdm.docs({ base: "test/fixtures/generate-index-docs", docs: { entries: import.meta.glob(["./**/*.{mdx,md}"], {
  "base": "./../generate-index-docs",
  "query": "?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23docs",
  "eager": true
}), schema: z.object({ title: z.string().default('Hello World') }) } });

export const blog = __fdm.doc({ base: "test/fixtures/generate-index", entries: import.meta.glob(["./**/*.{mdx,md}"], {
  "base": "./../generate-index",
  "query": "?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23blog",
  "eager": false
}) });

export const metaOnly = __fdm.meta();

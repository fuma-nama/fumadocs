import * as __fdm from "fumadocs-mdx/runtime/macro";
import * as __fdm_schema from "fumadocs-core/source/schema";

import { z } from 'zod';

export const docs = await __fdm.docs({ base: "test/fixtures/generate-index-docs", docs: { entries: import.meta.glob(["./**/*.{mdx,md}"], {
  "base": "./../generate-index-docs",
  "query": "?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23docs",
  "eager": true
}), schema: z.object({ title: z.string().default('Hello World') }) }, meta: { entries: import.meta.glob(["./**/{*.{json,yaml},meta{,.*}.{js,ts,jsx,tsx}}"], {
  "base": "./../generate-index-docs",
  "query": "?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23docs",
  "eager": true
}), schema: __fdm_schema.metaSchema } });

export const blog = await __fdm.docAsync({ base: "test/fixtures/generate-index", head: import.meta.glob(["./**/*.{mdx,md}"], {
  "base": "./../generate-index",
  "query": "?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23blog&only=frontmatter",
  "eager": true
}), body: import.meta.glob(["./**/*.{mdx,md}"], {
  "base": "./../generate-index",
  "query": "?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23blog"
}) });

export const metaOnly = await __fdm.meta({ base: "test/fixtures/generate-index", entries: import.meta.glob(["./**/{*.{json,yaml},meta{,.*}.{js,ts,jsx,tsx}}"], {
  "base": "./../generate-index",
  "query": "?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23metaOnly",
  "eager": true
}), schema: z.object({ pages: z.array(z.string()).optional() }) });

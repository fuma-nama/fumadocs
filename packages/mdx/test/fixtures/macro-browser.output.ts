import * as __fdm from "fumadocs-mdx/runtime/macro.browser";

import { z } from 'zod';

export const docs = /* @__PURE__ */ __fdm.docs({ entries: import.meta.glob(["./**/*.{mdx,md}"], {
  "base": "./../generate-index-docs",
  "query": "?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23docs",
  "eager": true
}) });

export const blog = /* @__PURE__ */ __fdm.doc({ entries: import.meta.glob(["./**/*.{mdx,md}"], {
  "base": "./../generate-index",
  "query": "?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23blog",
  "eager": false
}) });

export const metaOnly = /* @__PURE__ */ __fdm.meta();

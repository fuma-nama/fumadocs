import * as __fdm from "fumadocs-mdx/runtime/macro";
import * as __fdm_schema from "fumadocs-core/source/schema";
import * as __fd_glob_0_0 from "../generate-index-docs/folder/test.mdx?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23docs"
import * as __fd_glob_0_1 from "../generate-index-docs/index.mdx?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23docs"
import * as __fd_glob_1_0 from "../generate-index-docs/meta.json?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23docs"
import * as __fd_glob_2_0 from "../generate-index/folder/test.mdx?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23blog&only=frontmatter"
import * as __fd_glob_2_1 from "../generate-index/index.mdx?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23blog&only=frontmatter"
import * as __fd_glob_4_0 from "../generate-index/meta.json?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23metaOnly"

import { z } from 'zod';

export const docs = await __fdm.docs({ base: "test/fixtures/generate-index-docs", docs: { entries: {"folder/test.mdx": __fd_glob_0_0, "index.mdx": __fd_glob_0_1, }, schema: z.object({ title: z.string().default('Hello World') }) }, meta: { entries: {"meta.json": __fd_glob_1_0, }, schema: __fdm_schema.metaSchema } });

export const blog = await __fdm.docAsync({ base: "test/fixtures/generate-index", head: {"folder/test.mdx": __fd_glob_2_0, "index.mdx": __fd_glob_2_1, }, body: {"folder/test.mdx": () => import("../generate-index/folder/test.mdx?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23blog"), "index.mdx": () => import("../generate-index/index.mdx?macro_id=test%2Ffixtures%2Fmacro%2Fsource%2Ets%23blog"), } });

export const metaOnly = await __fdm.meta({ base: "test/fixtures/generate-index", entries: {"meta.json": __fd_glob_4_0, }, schema: z.object({ pages: z.array(z.string()).optional() }) });

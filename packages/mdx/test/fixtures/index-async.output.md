```ts title="server.ts"
// @ts-nocheck
import { default as __fd_glob_0_0 } from "./generate-index/folder/test.mdx?collection=docs&only=frontmatter"
import { default as __fd_glob_0_1 } from "./generate-index/index.mdx?collection=docs&only=frontmatter"
import { default as __fd_glob_2_0 } from "./generate-index/folder/test.mdx?collection=blogs&only=frontmatter"
import { default as __fd_glob_2_1 } from "./generate-index/index.mdx?collection=blogs&only=frontmatter"
import { server } from 'fumadocs-mdx/runtime/server';
import type * as Config from './config';

const create = server<typeof Config, import("fumadocs-mdx/runtime/types").InternalTypeConfig & {
  DocData: {
    blogs: {
      /**
       * extracted references (e.g. hrefs, paths), useful for analyzing relationships between pages.
       */
      extractedReferences: import("fumadocs-mdx").ExtractedReference[];
    },
  },
  DocHead: {
  },
}>();

export const docs = await create.docLazy("docs", "packages/mdx/test/fixtures/generate-index", {"folder/test.mdx": __fd_glob_0_0, "index.mdx": __fd_glob_0_1, }, {"folder/test.mdx": () => import("./generate-index/folder/test.mdx?collection=docs"), "index.mdx": () => import("./generate-index/index.mdx?collection=docs"), });

export const blogs = await create.docLazy("blogs", "packages/mdx/test/fixtures/generate-index", {"folder/test.mdx": __fd_glob_2_0, "index.mdx": __fd_glob_2_1, }, {"folder/test.mdx": () => import("./generate-index/folder/test.mdx?collection=blogs"), "index.mdx": () => import("./generate-index/index.mdx?collection=blogs"), });
```

```ts title="browser.ts"
// @ts-nocheck
import { browser } from 'fumadocs-mdx/runtime/browser';
import type * as Config from './config';

const create = browser<typeof Config, import("fumadocs-mdx/runtime/types").InternalTypeConfig & {
  DocData: {
    blogs: {
      /**
       * extracted references (e.g. hrefs, paths), useful for analyzing relationships between pages.
       */
      extractedReferences: import("fumadocs-mdx").ExtractedReference[];
    },
  },
  DocHead: {
  },
}>();
const browserCollections = {
  docs: create.doc("docs", {"folder/test.mdx": () => import("./generate-index/folder/test.mdx?collection=docs"), "index.mdx": () => import("./generate-index/index.mdx?collection=docs"), }),
  blogs: create.doc("blogs", {"folder/test.mdx": () => import("./generate-index/folder/test.mdx?collection=blogs"), "index.mdx": () => import("./generate-index/index.mdx?collection=blogs"), }),
};
export default browserCollections;
```
import { readFileSync } from 'node:fs';
import type { HastPluginDefinition, MdastPluginDefinition } from 'satteri';
import { defineCollections } from 'fumadocs-mdx/macro';
import { pageSchema } from 'fumadocs-core/source/schema';
import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins/rehype-code.core';
import { rehypeCodeFromHighlighter } from '@fumadocs/satteri/rehype-code';
import { transformerTwoslash } from 'fumadocs-twoslash';
import { createFileSystemTypesCache } from 'fumadocs-twoslash/cache-fs';
import { highlighter } from '@/lib/highlighter';

declare module 'satteri' {
  interface DataMap {
    manuscript?: string;
    raised?: string;
  }
}

/**
 * The file has a type error on purpose. Twoslash raises it as it would fail a docs build; the
 * landing catches it here and prints it, since its own build has to finish.
 */
let raised: string | undefined;

const remarkManuscript: MdastPluginDefinition = {
  name: 'remark-manuscript',
  before(_root, ctx) {
    raised = undefined;
    ctx.data.manuscript = readFileSync(ctx.fileURL!, 'utf8');
  },
};

/** the error raised while highlighting, so this runs after it */
const rehypeRaised: HastPluginDefinition = {
  name: 'rehype-raised',
  after(_root, ctx) {
    ctx.data.raised = raised;
  },
};

const pages = defineCollections({
  type: 'doc',
  dir: 'app/[lang]/(landing)/sections/write/content',
  compiler: 'satteri',
  schema: pageSchema,
  postprocess: { valueToExport: ['manuscript', 'raised'] },
  satteriOptions: {
    rehypeCodeOptions: false,
    mdastPlugins: [remarkManuscript],
    hastPlugins: [
      rehypeCodeFromHighlighter(
        ({ transformers }) => highlighter.override({ shikiTransformers: transformers }),
        {
          transformers: [
            ...(rehypeCodeDefaultOptions().transformers ?? []),
            transformerTwoslash({
              typesCache: createFileSystemTypesCache(),
              onTwoslashError(error) {
                const message = error instanceof Error ? error.message : String(error);
                // the compiler's own line in Twoslash's report, `[2345] index.ts:116 - Argument …`,
                // printed the way `tsc` prints it
                const diagnostic = /\[(\d+)\] \S+ - (.+)/.exec(message);
                raised = diagnostic ? `error TS${diagnostic[1]}: ${diagnostic[2]}` : message.trim();
              },
            }),
          ],
        },
      ),
      rehypeRaised,
    ],
  },
});

export const page = pages.entries[0];

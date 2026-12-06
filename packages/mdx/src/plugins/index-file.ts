import type { Core, Plugin, PluginContext } from '@/core';
import type { CollectionItem, DocCollectionItem, MetaCollectionItem } from '@/config/build';
import path from 'node:path';
import { type CodeGen, createCodegen, ident, slash } from '@/utils/codegen';
import type { EmitEntry } from '@/core';

export interface IndexFilePluginOptions {
  target?: 'default' | 'vite';

  /**
   * add `.js` extensions to imports, needed for ESM without bundler resolution
   */
  addJsExtension?: boolean;

  /**
   * Generate entry point for browser
   * @defaultValue true
   */
  browser?: boolean;
}

export interface IndexFilePlugin {
  ['index-file']?: {
    generateTypeConfig?: (this: PluginContext) => string | void;
  };
}

interface FileGenContext {
  core: Core;
  workspace?: string;
  codegen: CodeGen;
  tc: string;
}

export default function indexFile(options: IndexFilePluginOptions = {}): Plugin {
  const { target = 'default', addJsExtension, browser = true } = options;

  function generateTypeConfig(core: Core): string {
    const typeConfigs: string[] = ['import("fumadocs-mdx/runtime/types").InternalTypeConfig'];
    const ctx = core.getPluginContext();

    for (const plugin of core.getPlugins()) {
      const config = plugin['index-file']?.generateTypeConfig?.call(ctx);
      if (config) typeConfigs.push(config);
    }

    return typeConfigs.join(' & ');
  }

  return {
    name: 'index-file',
    configureServer(server) {
      // Vite uses `import.meta.glob`, other bundlers import every file of a collection
      if (!server.watcher || target === 'vite') return;
      let running = false;
      let pending = false;

      // events arriving during a regeneration are coalesced into one follow-up run
      const regenerate = () => {
        if (running) {
          pending = true;
          return;
        }

        running = true;
        this.core
          .emit({
            filterPlugin: (plugin) => plugin.name === 'index-file',
            filterWorkspace: () => false,
            write: true,
          })
          .finally(() => {
            running = false;
            if (pending) {
              pending = false;
              regenerate();
            }
          });
      };

      server.watcher.on('all', (event, file) => {
        // only adding or deleting entries changes the index
        if (event === 'change') return;
        if (this.core.getCollections().some((collection) => collection.hasFile(file))) regenerate();
      });
    },
    async emit() {
      const globCache = new Map<string, Promise<string[]>>();
      const { workspace, outDir } = this.core;
      const tc = generateTypeConfig(this.core);
      const toEmitEntry = async (
        path: string,
        content: (ctx: FileGenContext) => Promise<void>,
      ): Promise<EmitEntry> => {
        const codegen = createCodegen({
          target,
          outDir: outDir,
          jsExtension: addJsExtension,
          globCache,
        });
        await content({
          core: this.core,
          codegen,
          tc,
          workspace: workspace?.name,
        });
        return {
          path,
          content: codegen.toString(),
        };
      };

      const out: Promise<EmitEntry>[] = [toEmitEntry('server.ts', generateServerIndexFile)];

      if (browser) out.push(toEmitEntry('browser.ts', generateBrowserIndexFile));

      return await Promise.all(out);
    },
  };
}

async function generateServerIndexFile(ctx: FileGenContext) {
  const { core, codegen, tc } = ctx;
  codegen.lines.push(
    `import { server } from 'fumadocs-mdx/runtime/server';`,
    `import type * as Config from '${codegen.formatImportPath(core.configPath)}';`,
    '',
    `const create = server<typeof Config, ${tc}>();`,
  );

  async function generateCollectionObject(collection: CollectionItem): Promise<string | undefined> {
    const base = getBase(collection);

    switch (collection.type) {
      case 'docs': {
        if (collection.docs.async) {
          const [metaGlob, headGlob, bodyGlob] = await Promise.all([
            generateMetaCollectionGlob(ctx, collection.meta, true),
            generateDocCollectionFrontmatterGlob(ctx, collection.docs, true),
            generateDocCollectionGlob(ctx, collection.docs),
          ]);

          return `await create.docsLazy("${collection.name}", "${base}", ${metaGlob}, ${headGlob}, ${bodyGlob})`;
        }

        const [metaGlob, docGlob] = await Promise.all([
          generateMetaCollectionGlob(ctx, collection.meta, true),
          generateDocCollectionGlob(ctx, collection.docs, true),
        ]);

        return `await create.docs("${collection.name}", "${base}", ${metaGlob}, ${docGlob})`;
      }
      case 'doc':
        if (collection.async) {
          const [headGlob, bodyGlob] = await Promise.all([
            generateDocCollectionFrontmatterGlob(ctx, collection, true),
            generateDocCollectionGlob(ctx, collection),
          ]);

          return `await create.docLazy("${collection.name}", "${base}", ${headGlob}, ${bodyGlob})`;
        }

        return `await create.doc("${collection.name}", "${base}", ${await generateDocCollectionGlob(
          ctx,
          collection,
          true,
        )})`;
      case 'meta':
        return `await create.meta("${collection.name}", "${base}", ${await generateMetaCollectionGlob(
          ctx,
          collection,
          true,
        )})`;
    }
  }

  await codegen.pushAsync(
    core.getCollections().map(async (collection) => {
      const obj = await generateCollectionObject(collection);
      if (!obj) return;

      return `\nexport const ${collection.name} = ${obj};`;
    }),
  );
}

async function generateBrowserIndexFile(ctx: FileGenContext) {
  const { core, codegen, tc } = ctx;
  codegen.lines.push(
    `import { browser } from 'fumadocs-mdx/runtime/browser';`,
    `import type * as Config from '${codegen.formatImportPath(core.configPath)}';`,
    '',
    `const create = browser<typeof Config, ${tc}>();`,
  );

  async function generateCollectionObject(collection: CollectionItem): Promise<string | undefined> {
    switch (collection.type) {
      case 'docs':
        return generateCollectionObject(collection.docs);
      case 'doc':
        return `create.doc("${collection.name}", ${await generateDocCollectionGlob(ctx, collection)})`;
    }
  }

  codegen.lines.push('const browserCollections = {');

  await codegen.pushAsync(
    core.getCollections().map(async (collection) => {
      const obj = await generateCollectionObject(collection);
      if (!obj) return;

      return ident(`${collection.name}: ${obj},`);
    }),
  );

  codegen.lines.push('};', 'export default browserCollections;');
}

function getBase(collection: CollectionItem) {
  return slash(path.relative(process.cwd(), collection.dir));
}

function generateDocCollectionFrontmatterGlob(
  { codegen, workspace }: FileGenContext,
  collection: DocCollectionItem,
  eager = false,
) {
  return codegen.generateGlobImport(collection.patterns, {
    query: {
      collection: collection.name,
      only: 'frontmatter',
      workspace,
    },
    import: 'frontmatter',
    base: collection.dir,
    eager,
  });
}

function generateDocCollectionGlob(
  { codegen, workspace }: FileGenContext,
  collection: DocCollectionItem,
  eager = false,
) {
  return codegen.generateGlobImport(collection.patterns, {
    query: {
      collection: collection.name,
      workspace,
    },
    base: collection.dir,
    eager,
  });
}

function generateMetaCollectionGlob(
  { codegen, workspace }: FileGenContext,
  collection: MetaCollectionItem,
  eager = false,
) {
  return codegen.generateGlobImport(collection.patterns, {
    query: {
      collection: collection.name,
      workspace,
    },
    import: 'default',
    base: collection.dir,
    eager,
  });
}
